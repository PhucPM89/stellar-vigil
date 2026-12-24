export const VIGIL_DEPLOYMENT = {
  network: "Stellar Protocol 30 Testnet",
  testnetRpcUrl: "https://soroban-testnet.stellar.org",
  mainnetRpcUrl: "https://mainnet.sorobanrpc.com",
  xlmSacAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  ownerAddress: "GDTPR56P5VEQSDKORAYBZDW4VLTQT2Q5WR3ZYYAPN6GZY3XWTBAEFTDO",
  keeperAddress: "GDELKOYOIWRYWXULCADE27KACIUWUKJ732V6DTS4I2AMWSKOW2H7OQLZ",
  contracts: {
    vigilVault: {
      contractId: "CAGN3DYMPDWAFKMQAHSAAXBE4K476EGK62Q2UM3PORVQC6AVK7NINLWC",
      wasmSizeBytes: 18112,
      wasmHashHex: "c0fecb78c16c32b91e4814c2fc172840c2cefcd35668c82311ea191379ae8ff9",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/contract/CAGN3DYMPDWAFKMQAHSAAXBE4K476EGK62Q2UM3PORVQC6AVK7NINLWC",
    },
    vigilTargetDemo: {
      contractId: "CDOEQ5KYNO2BKA2NIPIDFTEIYS4RQ262VSTJ3MJ4OZ3T33KU3SF5E6D6",
      wasmSizeBytes: 715,
      wasmHashHex: "5252ed667e3e6b48d63aba4dc2bebf232071f746f30a893d900db5e2c6d8c6aa",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/contract/CDOEQ5KYNO2BKA2NIPIDFTEIYS4RQ262VSTJ3MJ4OZ3T33KU3SF5E6D6",
    },
  },
  ttlProof: {
    bumpTxHash: "c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e",
    bumpExplorerUrl:
      "https://stellar.expert/explorer/testnet/tx/c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e",
    nativeExtendTxHash: "0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d",
    nativeExtendExplorerUrl:
      "https://stellar.expert/explorer/testnet/tx/0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d",
    beforeInstanceLiveUntil: 6534246,
    afterInstanceLiveUntil: 6763420,
    beforeCodeLiveUntil: 6534244,
    afterCodeLiveUntil: 6763420,
    instanceDeltaLedgers: 229174,
    codeDeltaLedgers: 229176,
  },
  mainnetWatchlist: [
    {
      name: "Blend Fixed Pool",
      category: "Lending Pool",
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
      name: "Soroswap Factory",
      category: "DEX Core",
      contractId: "CA4HEQTL2WPEUYKYKCDOHCDNIV4QHNJ7EL4J4NQ6VADP7SYHVRYZ7AW2",
      network: "mainnet" as const,
    },
    {
      name: "Soroswap Router",
      category: "DEX Router",
      contractId: "CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH",
      network: "mainnet" as const,
    },
    {
      name: "Aquarius Router",
      category: "AMM Liquidity",
      contractId: "CBQDHNBFBZYE4MKPWBSJOPIYLW4SFSXAXUTSXJN76GNKYVYPCKWC6QUK",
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
      description: "Deploy VigilTargetDemo (715 B Protocol 30 WASM)",
      method: "deploy_target",
      hash: "4c585fee4b63939d4bb6288e81f2ce67a0aa218ca50db8fcd433736580cbd28a",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/4c585fee4b63939d4bb6288e81f2ce67a0aa218ca50db8fcd433736580cbd28a",
    },
    {
      description: "Deploy VigilVault (18,112 B Protocol 30 WASM)",
      method: "deploy_vault",
      hash: "43dc4450f3166d073f9cb7a909aae115b7404ad6164b64b20ee936eb8baf1a89",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/43dc4450f3166d073f9cb7a909aae115b7404ad6164b64b20ee936eb8baf1a89",
    },
    {
      description: "VigilTargetDemo.ping() — seed persistent state",
      method: "ping",
      hash: "a89662c3211cd17ef78ceb792f578f129860707eec749d67fa79be6dc4b19f13",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/a89662c3211cd17ef78ceb792f578f129860707eec749d67fa79be6dc4b19f13",
    },
    {
      description: "Register Policy #1 (Live Keeper Auction · 25 XLM)",
      method: "register_policy",
      hash: "e38be6f96872895534f59ab4f1df9e434fdfa3700fcf61ea729aea2108c36ae9",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/e38be6f96872895534f59ab4f1df9e434fdfa3700fcf61ea729aea2108c36ae9",
    },
    {
      description: "Keeper executes Policy #1 bump (+229,174 ledgers TTL)",
      method: "execute_bump",
      hash: "c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/c349535a9a874cac6dbe92a4fa583f14dc1a2cc49431776c003ede761b521c3e",
    },
    {
      description: "Register Policy #2 (Cooldown Guard · 5 XLM)",
      method: "register_policy",
      hash: "c38439ee9932ddc314afd11fcabb1212fd8759431e5aa75e64800e31f8f22f43",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/c38439ee9932ddc314afd11fcabb1212fd8759431e5aa75e64800e31f8f22f43",
    },
    {
      description: "Keeper executes Policy #2 bump (arms 50k cooldown)",
      method: "execute_bump",
      hash: "c70e7285a1cc3cba07fce4359b532f1649c0e650ca81ce02fbc37aa67e9a89c0",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/c70e7285a1cc3cba07fce4359b532f1649c0e650ca81ce02fbc37aa67e9a89c0",
    },
    {
      description: "Register Policy #3 (Paused Reserve · 5 XLM)",
      method: "register_policy",
      hash: "0f2e4cb4d331fdea99ed00636c1554fbc76f791943c4f2b293d7f0c38b84d68e",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/0f2e4cb4d331fdea99ed00636c1554fbc76f791943c4f2b293d7f0c38b84d68e",
    },
    {
      description: "Owner pauses Policy #3 (arms Pause Guard)",
      method: "pause_policy",
      hash: "2010dcc46b78b5d61be4a2d4dd10735993b6d1293e296e257f9f483697e578f1",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/2010dcc46b78b5d61be4a2d4dd10735993b6d1293e296e257f9f483697e578f1",
    },
    {
      description: "Register Policy #4 (Underfunded Solvency Guard · 0.05 XLM)",
      method: "register_policy",
      hash: "e633b91bf70d1ee6790673cfd5a8d9ce551f18bbf7cf8607a62eb9544e72acda",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/e633b91bf70d1ee6790673cfd5a8d9ce551f18bbf7cf8607a62eb9544e72acda",
    },
    {
      description: "Native L1 Operation.extendFootprintTtl (420,000 ledgers)",
      method: "ExtendFootprintTtlOp",
      hash: "0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d",
      explorerUrl:
        "https://stellar.expert/explorer/testnet/tx/0bddad5482ba44bffed3820194e75742114cef9af58d07ae11f2e40fbad8245d",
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
