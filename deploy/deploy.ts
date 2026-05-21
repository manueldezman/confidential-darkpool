import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";
import fs from "fs";
import path from "path";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { ethers, network } = hre;
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  const deployedFHECounter = await deploy("FHECounter", {
    from: deployer,
    log: true,
  });

  console.log(`FHECounter contract: `, deployedFHECounter.address);

  const tokenA = await deploy("MockTokenA", {
    contract: "MockERC20",
    from: deployer,
    args: ["Token A", "TKNA"],
    log: true,
  });

  const tokenB = await deploy("MockTokenB", {
    contract: "MockERC20",
    from: deployer,
    args: ["Token B", "TKNB"],
    log: true,
  });

  const darkPool = await deploy("ConfidentialDarkPool", {
    from: deployer,
    log: true,
  });

  console.log(`MockTokenA contract: `, tokenA.address);
  console.log(`MockTokenB contract: `, tokenB.address);
  console.log(`ConfidentialDarkPool contract: `, darkPool.address);

  if (network.name === "localhost" || network.name === "hardhat") {
    const mintAmount = ethers.parseUnits("1000000", 18);
    const mockTokenA = await ethers.getContractAt("MockERC20", tokenA.address);
    const mockTokenB = await ethers.getContractAt("MockERC20", tokenB.address);

    await (await mockTokenA.mint(deployer, mintAmount)).wait();
    await (await mockTokenB.mint(deployer, mintAmount)).wait();
    console.log(`Minted local test tokens to ${deployer}`);
  }

  const deployment = {
    network: network.name,
    chainId,
    deployer,
    contracts: {
      FHECounter: deployedFHECounter.address,
      ConfidentialDarkPool: darkPool.address,
      MockTokenA: tokenA.address,
      MockTokenB: tokenB.address,
    },
    deployedAt: new Date().toISOString(),
  };

  const deploymentsDir = path.join(process.cwd(), "frontend", "deployments");
  fs.mkdirSync(deploymentsDir, { recursive: true });
  fs.writeFileSync(path.join(deploymentsDir, `${network.name}.json`), JSON.stringify(deployment, null, 2));
  fs.writeFileSync(path.join(deploymentsDir, "latest.json"), JSON.stringify(deployment, null, 2));
};
export default func;
func.id = "deploy_confidential_darkpool"; // id required to prevent reexecution
func.tags = ["FHECounter", "ConfidentialDarkPool", "DarkPool"];
