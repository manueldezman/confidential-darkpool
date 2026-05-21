export const darkPoolAbi = [
  "function deposit(address token,uint256 amount)",
  "function submitOrder(address tokenIn,address tokenOut,bytes32 encryptedAmount,bytes32 encryptedDirection,bytes inputProof) returns (uint256 orderId)",
  "function getDeposit(address trader,address token) view returns (uint256)",
  "function getOrderAmount(uint256 orderId) view returns (bytes32)",
  "function getSettledAmount(uint256 orderId) view returns (bytes32)",
  "function getOrderInfo(uint256 orderId) view returns (address trader,address tokenIn,address tokenOut,uint8 status,address counterparty,uint256 createdAt)",
  "event OrderSubmitted(uint256 indexed orderId,address indexed trader,address tokenIn,address tokenOut)",
  "event OrderMatched(uint256 indexed orderIdA,uint256 indexed orderIdB,address counterpartyA,address counterpartyB)",
];

export const erc20Abi = [
  "function approve(address spender,uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner,address spender) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
];
