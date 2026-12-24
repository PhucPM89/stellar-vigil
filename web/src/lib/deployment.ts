export const VIGIL_DEPLOYMENT = {
  version: "2.0.0",
  network: "Stellar Protocol 30 Testnet",
  testnetRpcUrl: "https://soroban-testnet.stellar.org",
  mainnetRpcUrl: "https://mainnet.sorobanrpc.com",
  xlmSacAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  ownerAddress: "GDTPR56P5VEQSDKORAYBZDW4VLTQT2Q5WR3ZYYAPN6GZY3XWTBAEFTDO",
  keeperAddress: "GDELKOYOIWRYWXULCADE27KACIUWUKJ732V6DTS4I2AMWSKOW2H7OQLZ",
  sponsorAddress: "GBG3HGLYZLTXYHT3B2PHCU3A4X7RDPGTHUAR3DW4BU4XQC3VRLJUV6MW",
  contracts: {
    vigilVault: {
      contractId: "CA4E7LD6YPW5YRBH34UKNIXIZS7MDOB4HW3XXLL35T6UCOIA7FDJS734",
      wasmSizeBytes: 28421,
      wasmHashHex: "7d793b56a14f9c8a738a415456b50eeb5acd4a2956e721cab941a1933c431529",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/contract/CA4E7LD6YPW5YRBH34UKNIXIZS7MDOB4HW3XXLL35T6UCOIA7FDJS734",
    },
    vigilTargetDemo: {
      contractId: "CCUMEI3UPYFSSQS2QZUB4EATOPOAG32FUPGUCD3CV3VOXXSYWKGXZPB7",
      wasmSizeBytes: 715,
      wasmHashHex: "5252ed667e3e6b48d63aba4dc2bebf232071f746f30a893d900db5e2c6d8c6aa",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/contract/CCUMEI3UPYFSSQS2QZUB4EATOPOAG32FUPGUCD3CV3VOXXSYWKGXZPB7",
    },
    dagTargets: [
      {
        role: "Router",
        contractId: "CCUMEI3UPYFSSQS2QZUB4EATOPOAG32FUPGUCD3CV3VOXXSYWKGXZPB7",
        explorerUrl:
          "https://stellar.expert/explorer/testnet/contract/CCUMEI3UPYFSSQS2QZUB4EATOPOAG32FUPGUCD3CV3VOXXSYWKGXZPB7",
      },
      {
        role: "Factory",
        contractId: "CA2VNYPDX5KTVKXK2V6X2KCBYWB7DTKWW6L7UAB2BTX473VLDZLJL64C",
        explorerUrl:
          "https://stellar.expert/explorer/testnet/contract/CA2VNYPDX5KTVKXK2V6X2KCBYWB7DTKWW6L7UAB2BTX473VLDZLJL64C",
      },
      {
        role: "Oracle",
        contractId: "CCIPUUXIV6JZ7TQGHFA2UXCYUE7DLFVPBMQEWHQO7AOZR3GI6PHGRZKZ",
        explorerUrl:
          "https://stellar.expert/explorer/testnet/contract/CCIPUUXIV6JZ7TQGHFA2UXCYUE7DLFVPBMQEWHQO7AOZR3GI6PHGRZKZ",
      },
    ],
  },
  ttlProof: {
    bumpTxHash: "9e40677f199ca946c3b31c936283cf9d9ed184bc229b96f76b2651d1d8751270",
    bumpExplorerUrl:
      "https://stellar.expert/explorer/testnet/tx/9e40677f199ca946c3b31c936283cf9d9ed184bc229b96f76b2651d1d8751270",
    sweepBatchTxHash: "ab24f21b66adbc38908c9c1339b047734c4cec5d4420ba0765d6fc4b2ea7d11c",
    sweepBatchExplorerUrl:
      "https://stellar.expert/explorer/testnet/tx/ab24f21b66adbc38908c9c1339b047734c4cec5d4420ba0765d6fc4b2ea7d11c",
    sponsorTxHash: "67f7afe7cfb1e28b236ec50e21d3af86ff5ac8501c0d67b0ce448316e69e0ff8",
    sponsorExplorerUrl:
      "https://stellar.expert/explorer/testnet/tx/67f7afe7cfb1e28b236ec50e21d3af86ff5ac8501c0d67b0ce448316e69e0ff8",
    withdrawSponsorTxHash: "208cbd193b3b4ca16146b49fa8235e77d8b809a68af7d8fac8c9fbfcd9427eb9",
    nativeExtendTxHash: "1ca0f4dd11041cd26083aca318cb48efbab3a27ca7c58731bb742b648d822a70",
    nativeExtendExplorerUrl:
      "https://stellar.expert/explorer/testnet/tx/1ca0f4dd11041cd26083aca318cb48efbab3a27ca7c58731bb742b648d822a70",
    targetsExtendedInSingleTx: 3,
    beforeInstanceLiveUntil: 6537426,
    afterInstanceLiveUntil: 6766476,
    beforeCodeLiveUntil: 6764852,
    afterCodeLiveUntil: 6766476,
    instanceDeltaLedgers: 229050,
    factoryDeltaLedgers: 229048,
    oracleDeltaLedgers: 229046,
    codeDeltaLedgers: 1624,
  },
  mainnetWatchlist: [
    {
      name: "Aquarius Router",
      category: "AMM Contagion",
      contractId: "CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK",
      network: "mainnet" as const,
    },
    {
      name: "Blend Fixed Pool",
      category: "Lending DAG",
      contractId: "CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD",
      network: "mainnet" as const,
    },
    {
      name: "Reflector FX Oracle",
      category: "FX Oracle",
      contractId: "CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC",
      network: "mainnet" as const,
    },
    {
      name: "Soroswap Router",
      category: "DEX Router",
      contractId: "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH",
      network: "mainnet" as const,
    },
    {
      name: "Soroswap Factory",
      category: "DEX Core",
      contractId: "CA4HEQTL2WPEUYKYKCDOHCDNIV4QHNJ7EL4J4NQ6VADP7SYHVRYZ7AW2",
      network: "mainnet" as const,
    },
    {
      name: "USDC (Circle SAC)",
      category: "Stablecoin SAC",
      contractId: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
      network: "mainnet" as const,
    },
    {
      name: "XLM Native SAC",
      category: "Native Asset SAC",
      contractId: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
      network: "mainnet" as const,
    },
    {
      name: "Reflector DEX Oracle",
      category: "Archived Sample",
      contractId: "CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP",
      network: "mainnet" as const,
    },
  ],
  transactions: [
    {
      description: "Register Policy #1 (Atomic 3-Contract DeFi DAG · 25 XLM)",
      method: "register_graph_policy",
      hash: "28914fe88cb11177e9495ceccde312677ee5bd41c12ce2aa537aa8fc13dcee47",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/28914fe88cb11177e9495ceccde312677ee5bd41c12ce2aa537aa8fc13dcee47",
    },
    {
      description: "Community Sponsor co-funds Policy #1 (+10 XLM ERC-4626 shares)",
      method: "sponsor_policy",
      hash: "67f7afe7cfb1e28b236ec50e21d3af86ff5ac8501c0d67b0ce448316e69e0ff8",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/67f7afe7cfb1e28b236ec50e21d3af86ff5ac8501c0d67b0ce448316e69e0ff8",
    },
    {
      description: "Keeper executes Atomic 3-Contract DAG Bump (+229k ledgers × 3)",
      method: "execute_bump",
      hash: "9e40677f199ca946c3b31c936283cf9d9ed184bc229b96f76b2651d1d8751270",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/9e40677f199ca946c3b31c936283cf9d9ed184bc229b96f76b2651d1d8751270",
    },
    {
      description: "Community Sponsor redeems 20% pro-rata shares (0-stroop drift)",
      method: "withdraw_sponsor",
      hash: "208cbd193b3b4ca16146b49fa8235e77d8b809a68af7d8fac8c9fbfcd9427eb9",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/208cbd193b3b4ca16146b49fa8235e77d8b809a68af7d8fac8c9fbfcd9427eb9",
    },
    {
      description: "Keeper executes 1-TX Atomic Batch Sweep (Policies #2 + #3)",
      method: "execute_sweep_batch",
      hash: "ab24f21b66adbc38908c9c1339b047734c4cec5d4420ba0765d6fc4b2ea7d11c",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/ab24f21b66adbc38908c9c1339b047734c4cec5d4420ba0765d6fc4b2ea7d11c",
    },
    {
      description: "Owner pauses Policy #4 (arms Pause Guard)",
      method: "pause_policy",
      hash: "166a65ebe5b9b28a0e30baf88d1de88c44ecdf2780d6898914bf7fe8d7974615",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/166a65ebe5b9b28a0e30baf88d1de88c44ecdf2780d6898914bf7fe8d7974615",
    },
    {
      description: "Native L1 Operation.extendFootprintTtl (450,000 ledgers)",
      method: "ExtendFootprintTtlOp",
      hash: "1ca0f4dd11041cd26083aca318cb48efbab3a27ca7c58731bb742b648d822a70",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/1ca0f4dd11041cd26083aca318cb48efbab3a27ca7c58731bb742b648d822a70",
    },
  ],
};

// Deterministic US formatting across SSR & CSR (eliminates React hydration #418!)
const US_INT = new Intl.NumberFormat("en-US");

export function fmtInt(n: number | string): string {
  const num = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(num)) return "0";
  return US_INT.format(Math.round(num));
}

export function fmtXlm(stroops: string | number | bigint, decimals = 2): string {
  const val = Number(stroops) / 1e7;
  if (!Number.isFinite(val)) return "0.00";
  return val.toFixed(decimals);
}
