export const VIGIL_DEPLOYMENT = {
  version: "3.0.0",
  network: "Stellar Protocol 30 Testnet",
  testnetRpcUrl: "https://soroban-testnet.stellar.org",
  mainnetRpcUrl: "https://mainnet.sorobanrpc.com",
  xlmSacAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  ownerAddress: "GDTPR56P5VEQSDKORAYBZDW4VLTQT2Q5WR3ZYYAPN6GZY3XWTBAEFTDO",
  keeperAddress: "GDELKOYOIWRYWXULCADE27KACIUWUKJ732V6DTS4I2AMWSKOW2H7OQLZ",
  sponsorAddress: "GBG3HGLYZLTXYHT3B2PHCU3A4X7RDPGTHUAR3DW4BU4XQC3VRLJUV6MW",
  contracts: {
    "vigilVault": {
        "contractId": "CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX",
        "wasmSizeBytes": 36695,
        "wasmHashHex": "8d04b35c10cdf71ca788c62ab7e4fdbdd939bfca34739085abf0f798c6908247",
        "explorerUrl": "https://stellar.expert/explorer/testnet/contract/CDNOFNPAYKTA4FLKH6TEH3LRK4IZNIUTUYQWEF42ATIFQOFXKOXYLFTX"
    },
    "vigilTargetDemo": {
        "contractId": "CA4WMOPA6HUHLA7OUUPAAGGWXJ5SNTFY52KNHHIUBHV4YXRNFBLXG7UQ",
        "wasmSizeBytes": 715,
        "wasmHashHex": "5252ed667e3e6b48d63aba4dc2bebf232071f746f30a893d900db5e2c6d8c6aa",
        "explorerUrl": "https://stellar.expert/explorer/testnet/contract/CA4WMOPA6HUHLA7OUUPAAGGWXJ5SNTFY52KNHHIUBHV4YXRNFBLXG7UQ"
    },
    "vigilGuardAccount": {
        "contractId": "CAU2ED4I6VLQXS2BQQSQMFZ6FWBFGZSATFKFGJ2VRZMN36KUEXIVUH63",
        "wasmSizeBytes": 7538,
        "linkedPolicyId": 1,
        "liveHealthy": true,
        "explorerUrl": "https://stellar.expert/explorer/testnet/contract/CAU2ED4I6VLQXS2BQQSQMFZ6FWBFGZSATFKFGJ2VRZMN36KUEXIVUH63"
    },
    "dagTargets": [
        {
            "role": "Router",
            "contractId": "CA4WMOPA6HUHLA7OUUPAAGGWXJ5SNTFY52KNHHIUBHV4YXRNFBLXG7UQ",
            "explorerUrl": "https://stellar.expert/explorer/testnet/contract/CA4WMOPA6HUHLA7OUUPAAGGWXJ5SNTFY52KNHHIUBHV4YXRNFBLXG7UQ"
        },
        {
            "role": "Factory",
            "contractId": "CA5IBY6SAHWFRP43TYRDARM3UDI6NOSUYRVYXS756YCVTSMBF3FUNZWL",
            "explorerUrl": "https://stellar.expert/explorer/testnet/contract/CA5IBY6SAHWFRP43TYRDARM3UDI6NOSUYRVYXS756YCVTSMBF3FUNZWL"
        },
        {
            "role": "Oracle",
            "contractId": "CDKXZX72PM7KICOTMMW42HJNHJQR47NKH2MRJW77STPVAOYEBAGECHDJ",
            "explorerUrl": "https://stellar.expert/explorer/testnet/contract/CDKXZX72PM7KICOTMMW42HJNHJQR47NKH2MRJW77STPVAOYEBAGECHDJ"
        }
    ]
},
  ttlProof: {
    bumpTxHash: "86f561173cc7b5048aaa17dc9e2bad5898cee3bb06432fd683884ce3894a1ac3",
    bumpExplorerUrl: "https://stellar.expert/explorer/testnet/tx/86f561173cc7b5048aaa17dc9e2bad5898cee3bb06432fd683884ce3894a1ac3",
    sweepBatchTxHash: "4a481564b7157fc326179b8e4f4b0b15caf4550ffe2a24a077723d1a2877106e",
    sweepBatchExplorerUrl: "https://stellar.expert/explorer/testnet/tx/4a481564b7157fc326179b8e4f4b0b15caf4550ffe2a24a077723d1a2877106e",
    sponsorTxHash: "90145236939d18bc3fad1f7bf488bad52df51816aac1b2ab93d3b3eac3e9e95d",
    sponsorExplorerUrl: "https://stellar.expert/explorer/testnet/tx/90145236939d18bc3fad1f7bf488bad52df51816aac1b2ab93d3b3eac3e9e95d",
    withdrawSponsorTxHash: "f78f72c684c3ce231e070c60d777175182eecefc1e2b8ab500aa8ba134c537b3",
    nativeExtendTxHash: "d8682091e8d1401756a933552a3820e69dbeaeba4acbb3d63c0c23914a697c4a",
    nativeExtendExplorerUrl: "https://stellar.expert/explorer/testnet/tx/d8682091e8d1401756a933552a3820e69dbeaeba4acbb3d63c0c23914a697c4a",
    slaBondTxHash: "9424b049a93d6723525c5b8893697ba8dd8f944850971cda3b1d1f32cdefc3cc",
    slaSlashTxHash: "da14ec9cabf941f1b3bbb73dc5867c7c93bc045d11fbb4528a8cb49a0b739a1b",
    targetsExtendedInSingleTx: 3,
    beforeInstanceLiveUntil: 6554456,
    afterInstanceLiveUntil: 6783505,
    beforeCodeLiveUntil: 6776481,
    afterCodeLiveUntil: 6783505,
    instanceDeltaLedgers: 229049,
    factoryDeltaLedgers: 229047,
    oracleDeltaLedgers: 229045,
    codeDeltaLedgers: 7024,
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
        "description": "Register Policy #1 (Atomic 3-Contract DeFi DAG · 25 XLM)",
        "method": "register_graph_policy",
        "hash": "1738db0a81c2eea2d9432e2bcb3813f8a83880d1c62bf17412f99518dcf94ded",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/1738db0a81c2eea2d9432e2bcb3813f8a83880d1c62bf17412f99518dcf94ded"
    },
    {
        "description": "Community Sponsor co-funds Policy #1 (+10 XLM ERC-4626 shares)",
        "method": "sponsor_policy",
        "hash": "90145236939d18bc3fad1f7bf488bad52df51816aac1b2ab93d3b3eac3e9e95d",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/90145236939d18bc3fad1f7bf488bad52df51816aac1b2ab93d3b3eac3e9e95d"
    },
    {
        "description": "Keeper executes Atomic 3-Contract DAG Bump on Policy #1",
        "method": "execute_bump",
        "hash": "86f561173cc7b5048aaa17dc9e2bad5898cee3bb06432fd683884ce3894a1ac3",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/86f561173cc7b5048aaa17dc9e2bad5898cee3bb06432fd683884ce3894a1ac3"
    },
    {
        "description": "Community Sponsor redeems 20% pro-rata shares (0-stroop solvency)",
        "method": "withdraw_sponsor",
        "hash": "f78f72c684c3ce231e070c60d777175182eecefc1e2b8ab500aa8ba134c537b3",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/f78f72c684c3ce231e070c60d777175182eecefc1e2b8ab500aa8ba134c537b3"
    },
    {
        "description": "Register Policy #2 (Factory Cooldown Guard · 5 XLM)",
        "method": "register_policy",
        "hash": "734a751a34ca3b65af39d03bdf7e36d6a7f73f4fab048f5c113cc9ba680e1510",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/734a751a34ca3b65af39d03bdf7e36d6a7f73f4fab048f5c113cc9ba680e1510"
    },
    {
        "description": "Register Policy #3 (Oracle Batch-Sweep Guard · 5 XLM)",
        "method": "register_policy",
        "hash": "0939639188d63564301e7b24d851dc5dd49e6dd65c035727db5f2847409438eb",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/0939639188d63564301e7b24d851dc5dd49e6dd65c035727db5f2847409438eb"
    },
    {
        "description": "Keeper executes 1-TX Atomic Batch Sweep (Policies #2 + #3)",
        "method": "execute_sweep_batch",
        "hash": "4a481564b7157fc326179b8e4f4b0b15caf4550ffe2a24a077723d1a2877106e",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/4a481564b7157fc326179b8e4f4b0b15caf4550ffe2a24a077723d1a2877106e"
    },
    {
        "description": "Register Policy #4 (Paused Reserve Guard · 5 XLM)",
        "method": "register_policy",
        "hash": "f98cce7c32bb7ef9c7f74f53c38cccea66ba2b8ee67b76c171a5da95cd0d8bdf",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/f98cce7c32bb7ef9c7f74f53c38cccea66ba2b8ee67b76c171a5da95cd0d8bdf"
    },
    {
        "description": "Owner pauses Policy #4 (arms Pause Guard)",
        "method": "pause_policy",
        "hash": "6b667f079dafa5f03c68c9ac184dd068b31bceb4138b2a2135cc052c33f26220",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/6b667f079dafa5f03c68c9ac184dd068b31bceb4138b2a2135cc052c33f26220"
    },
    {
        "description": "Register Policy #5 (Underfunded Solvency Guard · 0.05 XLM)",
        "method": "register_policy",
        "hash": "4daf7797e9551022057d9cd2fbec2f085f4fb4275fd7570f5329b1d7777251f7",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/4daf7797e9551022057d9cd2fbec2f085f4fb4275fd7570f5329b1d7777251f7"
    },
    {
        "description": "Native L1 Operation.extendFootprintTtl (450,000 ledgers)",
        "method": "ExtendFootprintTtlOp",
        "hash": "d8682091e8d1401756a933552a3820e69dbeaeba4acbb3d63c0c23914a697c4a",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/d8682091e8d1401756a933552a3820e69dbeaeba4acbb3d63c0c23914a697c4a"
    },
    {
        "description": "v3.0 · Register Policy #6 (Bonded SLA Slashing Guard · 5 XLM)",
        "method": "register_policy",
        "hash": "f94839d115b87c1fa2b1127a35785227bc98f4c052732ea3e1e3e30702695dd7",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/f94839d115b87c1fa2b1127a35785227bc98f4c052732ea3e1e3e30702695dd7"
    },
    {
        "description": "v3.0 · SLA Keeper Bonds 10 XLM Collateral (1-ledger grace, 40% slash penalty)",
        "method": "bond_sla_keeper",
        "hash": "9424b049a93d6723525c5b8893697ba8dd8f944850971cda3b1d1f32cdefc3cc",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/9424b049a93d6723525c5b8893697ba8dd8f944850971cda3b1d1f32cdefc3cc"
    },
    {
        "description": "v3.0 · LIVE SLA Breach Rescue & 40% Stake Slash (+2 XLM Rescuer + 2 XLM Auto-Refill!)",
        "method": "execute_bump_and_slash_sla",
        "hash": "da14ec9cabf941f1b3bbb73dc5867c7c93bc045d11fbb4528a8cb49a0b739a1b",
        "explorerUrl": "https://stellar.expert/explorer/testnet/tx/da14ec9cabf941f1b3bbb73dc5867c7c93bc045d11fbb4528a8cb49a0b739a1b"
    }
],
} as const;

export function fmtInt(n: number | string | bigint): string { return Number(n).toLocaleString("en-US"); }
export function fmtXlm(stroops: string | number | bigint, digits = 2): string { return (Number(stroops) / 1e7).toFixed(digits); }
