import { BrowserProvider, Contract, ZeroHash, formatUnits, parseUnits } from "/vendor/ethers.js";
import { createInstance, initSDK, SepoliaConfig } from "/vendor/relayer-sdk-js.js";
import { darkPoolAbi, erc20Abi } from "./abi.js";

const state = {
  deployment: null,
  provider: null,
  signer: null,
  userAddress: "",
  fhevm: null,
  pool: null,
  tokenA: null,
  tokenB: null,
};

const els = {
  connectWallet: document.querySelector("#connectWallet"),
  networkBadge: document.querySelector("#networkBadge"),
  poolAddress: document.querySelector("#poolAddress"),
  tokenAAddress: document.querySelector("#tokenAAddress"),
  tokenBAddress: document.querySelector("#tokenBAddress"),
  walletAddress: document.querySelector("#walletAddress"),
  walletTokenA: document.querySelector("#walletTokenA"),
  walletTokenB: document.querySelector("#walletTokenB"),
  depositTokenA: document.querySelector("#depositTokenA"),
  depositTokenB: document.querySelector("#depositTokenB"),
  refreshBalances: document.querySelector("#refreshBalances"),
  depositForm: document.querySelector("#depositForm"),
  depositToken: document.querySelector("#depositToken"),
  depositAmount: document.querySelector("#depositAmount"),
  orderForm: document.querySelector("#orderForm"),
  orderPair: document.querySelector("#orderPair"),
  orderAmount: document.querySelector("#orderAmount"),
  orderDirection: document.querySelector("#orderDirection"),
  decryptForm: document.querySelector("#decryptForm"),
  decryptOrderId: document.querySelector("#decryptOrderId"),
  decryptResult: document.querySelector("#decryptResult"),
  publicDecryptForm: document.querySelector("#publicDecryptForm"),
  publicOrderId: document.querySelector("#publicOrderId"),
  publicDecryptResult: document.querySelector("#publicDecryptResult"),
  activityLog: document.querySelector("#activityLog"),
  clearLog: document.querySelector("#clearLog"),
};

function log(message) {
  const item = document.createElement("li");
  item.textContent = `${new Date().toLocaleTimeString()} ${message}`;
  els.activityLog.prepend(item);
}

function setBusy(formOrButton, busy) {
  const buttons = formOrButton.querySelectorAll ? formOrButton.querySelectorAll("button") : [formOrButton];
  for (const button of buttons) button.disabled = busy;
}

function requireWallet() {
  if (!state.signer || !state.pool) {
    throw new Error("Connect a wallet before using the dark pool.");
  }
}

function shortAddress(address) {
  return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "Not connected";
}

async function loadDeployment() {
  const response = await fetch("./deployments/latest.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Missing frontend/deployments/latest.json. Run the deploy script first.");
  state.deployment = await response.json();

  els.poolAddress.textContent = state.deployment.contracts.ConfidentialDarkPool;
  els.tokenAAddress.textContent = state.deployment.contracts.MockTokenA;
  els.tokenBAddress.textContent = state.deployment.contracts.MockTokenB;
  els.networkBadge.textContent = `${state.deployment.network} (${state.deployment.chainId})`;
}

async function connectWallet() {
  if (!window.ethereum) throw new Error("No injected wallet found.");

  state.provider = new BrowserProvider(window.ethereum);
  await state.provider.send("eth_requestAccounts", []);
  state.signer = await state.provider.getSigner();
  state.userAddress = await state.signer.getAddress();

  const network = await state.provider.getNetwork();
  if (Number(network.chainId) !== state.deployment.chainId) {
    log(`Wallet chain ${network.chainId} differs from deployment chain ${state.deployment.chainId}.`);
  }

  state.pool = new Contract(state.deployment.contracts.ConfidentialDarkPool, darkPoolAbi, state.signer);
  state.tokenA = new Contract(state.deployment.contracts.MockTokenA, erc20Abi, state.signer);
  state.tokenB = new Contract(state.deployment.contracts.MockTokenB, erc20Abi, state.signer);

  els.walletAddress.textContent = `${shortAddress(state.userAddress)} (${state.userAddress})`;
  els.connectWallet.textContent = "Wallet Connected";

  if (state.deployment.chainId === 11155111) {
    await initSDK();
    state.fhevm = await createInstance({ ...SepoliaConfig, network: window.ethereum });
    log("Relayer SDK initialized for Sepolia.");
  } else {
    log("Connected to local/mock network. FHE encryption needs Sepolia Relayer SDK in the browser.");
  }

  await refreshBalances();
}

async function refreshBalances() {
  requireWallet();
  const [walletA, walletB, depositA, depositB] = await Promise.all([
    state.tokenA.balanceOf(state.userAddress),
    state.tokenB.balanceOf(state.userAddress),
    state.pool.getDeposit(state.userAddress, state.deployment.contracts.MockTokenA),
    state.pool.getDeposit(state.userAddress, state.deployment.contracts.MockTokenB),
  ]);

  els.walletTokenA.textContent = formatUnits(walletA, 18);
  els.walletTokenB.textContent = formatUnits(walletB, 18);
  els.depositTokenA.textContent = formatUnits(depositA, 18);
  els.depositTokenB.textContent = formatUnits(depositB, 18);
}

function selectedDepositToken() {
  return els.depositToken.value === "A" ? state.tokenA : state.tokenB;
}

function selectedOrderTokens() {
  if (els.orderPair.value === "A_TO_B") {
    return [state.deployment.contracts.MockTokenA, state.deployment.contracts.MockTokenB];
  }
  return [state.deployment.contracts.MockTokenB, state.deployment.contracts.MockTokenA];
}

async function handleDeposit(event) {
  event.preventDefault();
  requireWallet();
  setBusy(els.depositForm, true);
  try {
    const token = selectedDepositToken();
    const amount = parseUnits(els.depositAmount.value || "0", 18);

    log("Approving ERC-20 collateral...");
    await (await token.approve(state.deployment.contracts.ConfidentialDarkPool, amount)).wait();

    log("Depositing collateral...");
    await (await state.pool.deposit(await token.getAddress(), amount)).wait();
    log("Deposit complete.");
    await refreshBalances();
  } catch (error) {
    log(error.message || String(error));
  } finally {
    setBusy(els.depositForm, false);
  }
}

async function handleOrder(event) {
  event.preventDefault();
  requireWallet();
  if (!state.fhevm) {
    log("Encrypted browser input is only enabled after Relayer SDK initialization on Sepolia.");
    return;
  }

  setBusy(els.orderForm, true);
  try {
    const [tokenIn, tokenOut] = selectedOrderTokens();
    const amount = BigInt(els.orderAmount.value || "0");
    const direction = Number(els.orderDirection.value);

    const input = state.fhevm.createEncryptedInput(state.deployment.contracts.ConfidentialDarkPool, state.userAddress);
    input.add64(amount);
    input.add8(direction);
    const encrypted = await input.encrypt();

    log("Submitting encrypted order...");
    const tx = await state.pool.submitOrder(tokenIn, tokenOut, encrypted.handles[0], encrypted.handles[1], encrypted.inputProof);
    const receipt = await tx.wait();
    const eventLog = receipt.logs
      .map((entry) => {
        try {
          return state.pool.interface.parseLog(entry);
        } catch {
          return null;
        }
      })
      .find((entry) => entry?.name === "OrderSubmitted");

    log(`Order submitted${eventLog ? `: #${eventLog.args.orderId}` : "."}`);
  } catch (error) {
    log(error.message || String(error));
  } finally {
    setBusy(els.orderForm, false);
  }
}

async function handleUserDecrypt(event) {
  event.preventDefault();
  requireWallet();
  if (!state.fhevm) {
    log("User decrypt is only enabled after Relayer SDK initialization on Sepolia.");
    return;
  }

  setBusy(els.decryptForm, true);
  try {
    const orderId = BigInt(els.decryptOrderId.value);
    const handle = await state.pool.getOrderAmount(orderId);
    if (handle === ZeroHash) {
      els.decryptResult.textContent = "No encrypted amount found for that order.";
      return;
    }

    const keypair = state.fhevm.generateKeypair();
    const startTimestamp = Math.floor(Date.now() / 1000);
    const durationDays = 7;
    const eip712 = state.fhevm.createEIP712(
      keypair.publicKey,
      [state.deployment.contracts.ConfidentialDarkPool],
      startTimestamp,
      durationDays,
    );
    const signature = await state.signer.signTypedData(eip712.domain, { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification }, eip712.message);
    const decrypted = await state.fhevm.userDecrypt(
      [{ handle, contractAddress: state.deployment.contracts.ConfidentialDarkPool }],
      keypair.privateKey,
      keypair.publicKey,
      signature,
      [state.deployment.contracts.ConfidentialDarkPool],
      state.userAddress,
      startTimestamp,
      durationDays,
    );

    els.decryptResult.textContent = `Private order amount: ${decrypted[handle].toString()}`;
  } catch (error) {
    log(error.message || String(error));
  } finally {
    setBusy(els.decryptForm, false);
  }
}

async function handlePublicDecrypt(event) {
  event.preventDefault();
  requireWallet();
  if (!state.fhevm) {
    log("Public decrypt is only enabled after Relayer SDK initialization on Sepolia.");
    return;
  }

  setBusy(els.publicDecryptForm, true);
  try {
    const orderId = BigInt(els.publicOrderId.value);
    const handle = await state.pool.getSettledAmount(orderId);
    if (handle === ZeroHash) {
      els.publicDecryptResult.textContent = "No settled amount found for that order.";
      return;
    }
    const decrypted = await state.fhevm.publicDecrypt([handle]);
    els.publicDecryptResult.textContent = `Public fill amount: ${decrypted.clearValues[handle].toString()}`;
  } catch (error) {
    log(error.message || String(error));
  } finally {
    setBusy(els.publicDecryptForm, false);
  }
}

async function boot() {
  await loadDeployment();
  els.connectWallet.addEventListener("click", () => connectWallet().catch((error) => log(error.message || String(error))));
  els.refreshBalances.addEventListener("click", () => refreshBalances().catch((error) => log(error.message || String(error))));
  els.depositForm.addEventListener("submit", handleDeposit);
  els.orderForm.addEventListener("submit", handleOrder);
  els.decryptForm.addEventListener("submit", handleUserDecrypt);
  els.publicDecryptForm.addEventListener("submit", handlePublicDecrypt);
  els.clearLog.addEventListener("click", () => (els.activityLog.innerHTML = ""));
  log("Frontend ready. Deploy locally or to Sepolia, then connect a wallet.");
}

boot().catch((error) => log(error.message || String(error)));
