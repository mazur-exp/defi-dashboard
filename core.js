// core.js - данные и расчёт DeFi-портфеля (CGS) без DOM.
// Один и тот же файл грузит страница (<script src="core.js">, глобальные CONFIG, state, fetch*)
// и сервер дашборда dash.mazur.work (Node: globalThis.ethers = require('ethers'); require('./core.js').snapshot()).
// Здесь: CONFIG, адреса, RPC и API, загрузка данных, расчёт зон, «Вложено своих». Отрисовка - в index.html.
// Вынесено из index.html 11.12.2026 (сборка 2026-12-11.8), логика не менялась.
if (typeof ethers === 'undefined') throw new Error('core.js: нужен ethers 5.7.2 (в браузере - <script>, в Node - globalThis.ethers)');
// ======= CONFIGURATION =======
const CONFIG = {
  buildId: '2026-12-13.1',   // видно на карточке «Бенчмарк» — чтобы по скриншоту было ясно, какая сборка
  wallet: '0x50E779Be63945354414162a05416E48DEDB8376E',
  btcWallet: 'bc1qn576x99g0devh8cnf0d45kradm5t06j4x2g9cp',
  rpc: 'https://arbitrum-one-rpc.publicnode.com',
  rpcArbitrumFallback: 'https://arb1.arbitrum.io/rpc',
  rpcEthMainnet: 'https://ethereum-rpc.publicnode.com',
  rpcEthFallback: 'https://eth.llamarpc.com',
  rpcBase: 'https://base-rpc.publicnode.com',
  rpcBaseFallback: 'https://mainnet.base.org',
  // Arc (chain id 5042, gas-токен USDC). Публичный rpc.mainnet.arc.io режет eth_getLogs и даёт rate limit, Blockdaemon стабильнее.
  rpcArc: 'https://rpc.blockdaemon.mainnet.arc.io',
  rpcArcFallback: 'https://arc.drpc.org', // 13.11.2026: из браузера Blockdaemon и rpc.mainnet.arc.io отдали «Failed to fetch» (CORS/лимит), drpc отвечал; для eth_call его лимитов хватает
  refreshInterval: 30000, // 30 sec
  // Contract addresses (Arbitrum)
  aavePool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
  aaveDataProvider: '0x69FA688f1Dc47d4B5d8029D5a35FB7a548310654',
  chainlinkETH: '0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612',
  chainlinkBTC: '0x6ce185860a4963106506C203335A2910413708e9',
  gmBTCUSD: '0x47c031236e19d024b42f8AE6780E44A573170703',
  gmETHUSD: '0x70d95587d40A2caf56bd97485aB3Eec10Bee6336',
  // GMX Reader + DataStore for GM token pricing
  gmxReader: '0x23D4Da5C7C6902D4C86d551CaE60d5755820df9E',
  gmxDataStore: '0xFD70de6b91282D8017aA4E741e9Ae325CAb992d8',
  // ===== 11.12.2026: GM BTC/USD куплен из сети Ethereum (GMX multichain). Токен GM лежит в Ethereum, а не в Arbitrum =====
  gmBTCUSD_eth: '0x91dd54AA8BA9Dfde8b956Cfb709a7c418f870e21', // GM: BTC/USD [WBTC-USDC] как токен в Ethereum
  gmxAccountUSDCKey: '0xdb27f025f01fd9894a372a68d538c4af10b771df6c5dbdb5efd0c08a9ed1445c', // DataStore: баланс USDC на счёте GMX (GMX Account) этого кошелька
  // Свои GM (Stability): в пропорции 70/30 считаются в Stability, а не в Yield. Разделение как у PT: по происхождению денег.
  gmxAccountGMKey: '0x7d2ae2535e63a82e2943df083b5ac8b9f3ddc283f9656316ee7c4de11d5d563a', // DataStore: баланс GM BTC/USD на счёте GMX (докупка 200 USDC 11.12.2026 легла туда)
  gmOwn: { qty: 10437.981032, cost: 20531.75, date: '2026-12-11', txHash: '0x7e1a99c2662236770dad8179e6ecf3cdf9e36ad79a611262dcad138d0f0826a8', note: '30% Stability по триггеру BTC −30% (курс, Урок 4). Отправлено 20,537 USDC: 20,331.75 → 10,336.290119 GM (Ethereum), затем 200 USDC со счёта GMX → 101.690913 GM (счёт GMX); на счёте GMX осталось 5.25 USDC.' },
  USDG: '0x004B506865409877C9fA29bfb1ebA929984B9bbC', // USDG (Paxos) в Arbitrum
  // Morpho: ликвидный резерв Stability (40%, под триггер BTC −50%). deposited = сколько USDG внесено (обновлять при каждом депозите/выводе)
  morpho: { vault: '0x390c1bb01F3F627144a40617e287d4cE3D5aBCfa', name: 'Gauntlet USDG Premium', chain: 'Arbitrum', deposited: 27377.120119, date: '2026-12-11', txHash: '0x7a4f292b187a3250e140f7bf8bc7a0db5cbf998f0102ed86ad1bc2680914d7c4' },
  // GM market structures (indexToken, longToken, shortToken)
  gmBTCMarket: {
    marketToken: '0x47c031236e19d024b42f8AE6780E44A573170703',
    indexToken: '0x47904963fc8b2340414262125aF798B9655E58Cd',
    longToken: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f',
    shortToken: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  },
  gmETHMarket: {
    marketToken: '0x70d95587d40A2caf56bd97485aB3Eec10Bee6336',
    indexToken: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
    longToken: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
    shortToken: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  },
  // Token addresses (Arbitrum)
  WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
  WBTC: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f',
  USDC: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  USDCe: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
  USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
  ARB: '0x912CE59144191C1204E64559FE8253a0e49E6548',
  // GM pool entry costs (from History)
  gmBTCEntryCost: 20531.75, // 11.12.2026: НОВАЯ позиция на СВОИ (Stability, триггер BTC −30%): 10,437.981032 GM за 20,531.75 USDC (10,336.290119 GM токеном в Ethereum + 101.690913 GM на счёте GMX), см. gmOwn. Прежняя: 2026-12-05 позиция ЗАКРЫТА. Остаток 565.90 GM продан Single по правилу HF < 1.3 (Урок 4): 0.02481769 WBTC ≈ $1,074.61 vs cost $1,202.71, realized −$128, tx 0x57f11ac9. Ранее: USD cost basis ОСТАТКА GM BTC/USD: 565.90 GM. Было 15,791 за 7,429.66 GM (откуп 2026-06-05); 2026-11-01 триггер −7%: продано 3,690 GM (cost $7,843, получено $9,204, realized +$1,361); 2026-11-11 триггер −15%: продано 2,617.76 GM = 70% остатка (cost $5,563.60, получено $6,354.57 в WBTC Single, realized +$791, tx 0x284d830a). 2026-12-03 триггер −30% по часам BTC: продано 556 GM = остаток 1,121.90 × доля BTC в пуле 49.6% (cost $1,181.69, получено $1,170.47 = 0.02158445 WBTC Single, realized −$11, tx 0x1e89633f). Остаток 565.90 GM ждёт −50% по BTC ($39,552).
  gmBTCRealizedPnL: -1941, // realized при продаже старого GM BTC/USD 2026-06-05 (получено ~$31,791 = 0.2634 BTC + 15,811 USDC vs вход $33,732). tx sell 0x87b20f02...
  gmETHEntryCost: 0, // 2026-12-05: позиция ЗАКРЫТА. Остаток 1,378.6156 GM продан Single по правилу HF < 1.3 (Урок 4): 1.45326062 WETH ≈ $1,979.34 vs cost $2,575.36, realized −$596, tx 0xb64d82c3. Ранее: cost basis ОСТАТКА GM ETH/USD: 1,378.6156 GM. 2026-11-15 триггер −30% по часам ETH: продано 1,340 GM = остаток 2,718.6156 × доля ETH в пуле 49.3% (cost $2,503.22, получено $2,188.04 = 1.230979 WETH Single, realized −$315, tx 0xf2dfce09). До этого: 2,718.6155 GM. Было 16,928.59 за 9,062.0355 GM (12,487 переоткрытие 2026-09-01 + 4,441.59 докупка 2026-11-01); 2026-11-11 триггер −15%: продано 6,343.42 GM = 70% остатка (cost $11,850.01, получено $11,151.55 в WETH Single, realized −$698, tx 0xa4747382). Прошлая позиция ($21,948) закрыта 2026-05-19 → CLMM Base, realized +$236.
  gmETHEntryDate: '2026-09-01', // дата входа в ТЕКУЩИЙ GM ETH/USD — для расчёта комиссий отдельно от BTC-пула
  gmETHClosedDate: '2026-12-05', // оба GM закрыты 05.12.2026 по правилу HF < 1.3
  gmETHRealizedPnL: 236, // +$236 realized при продаже прошлого GM-ETH (продал $22,184 vs вход $21,948)
  gmEntryDate: '2026-12-11', // дата входа в ТЕКУЩИЙ GM BTC/USD (свои, Stability; прежний вход 2026-06-05 закрыт 05.12)
  gmEntryTimestamp: 1780682198, // UNIX timestamp откупа GM (2026-06-05T17:56:38Z, tx 0x7123e5f0)
  gmEntryTxHash: '0x7123e5f0d9ed9fb11c206ee714b42a3c37bad78bb9d6d38fb2e1925a56341bc8',
  assemblyDate: '2026-03-20', // ИСХОДНАЯ дата сборки портфеля (первый GM-пул) — для подписи «точки сборки». НЕ путать с gmEntryDate (дата текущего GM, для комиссий).
  // ======= ТОЧКА ОТСЧЁТА ТРИГГЕРОВ =======
  // Урок 5: «Все последующие триггеры падения считаем от НОВОЙ точки, с которой доводили LTV до 50%».
  // ПЕРЕСЧИТАНА 2026-09-01 при доборе займа $34,866 (LTV 30.8% → 49.97%).
  //   Chainlink на блоке добора 500541844 (tx 0x5fcf8b4a, 06:03:10 UTC): ETH $2,482.31, BTC $79,104.69.
  // Предыдущая точка (сборка портфеля 2026-03-20): ETH $2,137.45, BTC $69,871.45 — БОЛЬШЕ НЕ ДЕЙСТВУЕТ.
  entryETH: 2482.31, // ETH при доборе LTV до 50% (НЕ путать с weighted avg по P&L!)
  entryBTC: 79104.69, // BTC при доборе LTV до 50% — для триггеров BTC
  entryResetHistory: [
    { date: '2026-03-20', reason: 'Сборка портфеля (покупка первого GM-пула)', eth: 2137.45, btc: 69871.45 },
    { date: '2026-09-01', reason: 'Добор займа до LTV 50% (Урок 5)', eth: 2482.31, btc: 79104.69, txHash: '0x5fcf8b4ab4cd6b2840a5e61685ae1ac826d268f87c6f7bc38153a08d594dc82b' },
  ],
  // Точка БЕЗУБЫТОЧНОСТИ Growth Zone (для P&L, НЕ для триггеров):
  //   средневзвешенная по всем покупкам ETH в Growth (LP1+LP2+ETH-sep)
  weightedAvgETH: 3468.02, // 2026-11-15: (225,074.75 + 1.230979×$1,777.48 GM-цикл −30%) / 65.530979 ETH. Было 3500.38 = 225,074.75 / 64.3000 ETH (сверено с плиткой P&L Growth 11.11.2026); (213471 + 0.17952×$2514 CLMM fees 2026-09-13 + 5.41129651×$2060.8 GM-цикл 2026-11-11) / (58.7092 + 0.17952 + 5.41129651) ETH = blended ETH entry
  weightedAvgETHCostBasis: 225074, // USD cost basis для P&L Growth Zone ETH (вкл. DCA 06.06 $9,990 + CLMM fees 07.19 $660 + CLMM fees 13.09 $451 + 5.4113 WETH из GM-цикла −15% 11.11 $11,152)
  // ======= UNISWAP V3 CLMM на BASE =======
  // NonfungiblePositionManager на Base (canonical Uniswap v3)
  uniswapNPMBase: '0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1',
  uniswapFactoryBase: '0x33128a8fC17869897dcE68Ed026d694621f6FDfD',
  // Token addresses на Base
  WETH_BASE: '0x4200000000000000000000000000000000000006',
  USDC_BASE: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  // Текущая позиция CLMM Алекса
  uniswapPositionTokenId: null, // ЗАКРЫТА 05.12.2026 (была #5150479): вышла из диапазона вниз, ETH −34.9% от цены открытия (стоп −30%, Урок 4), 5.621294 WETH → залог Aave
  uniswapClmmCostBasis: 0, // ЗАКРЫТА 05.12.2026 (cost был 10963). остаток после снятия 50% ликвидности 05.11.2026 (tx 0xdbc80c57). При открытии $21,926 (5.634 WETH + 10,007 USDC)
  uniswapClmmEntryDate: '2026-05-19',
  uniswapClmmFeesSince: '2026-12-03T16:32:00Z', // последний сбор комиссий (tx 0x21ac1019, Base block 65625724, сверено по RPC; до этого 0x84efe313 05.11) — APR и дни считаем от этой даты
  uniswapClmmEntryTxHash: null, // TODO: добавить когда Алекс пришлёт
  uniswapClmmPair: 'ETH/USDC',
  uniswapClmmFeeBips: 3000, // 0.3% = 3000 (Uniswap fee tier в bips × 100)
  uniswapClmmRangeLow: 1504.23,
  uniswapClmmRangeHigh: 3203.50,
  uniswapClmmEntryETH: 2.817, // остаток после снятия 50% (05.11.2026); при открытии 5.634
  uniswapClmmEntryUSDC: 5003.5, // остаток после снятия 50% (05.11.2026); при открытии 10,007
  clmmExitAlertPct: 3, // алерт «пора анстейкать / готовить второй диапазон» за 3% до нижней границы (решение 05.11.2026)
  // ======= AERO CL (Slipstream) на ARC — тест, вторая половина CLMM =======
  // Вторая половина Uniswap-позиции (снята 05.11.2026) переехала мостами Base → Arc и легла в Aero WETH/USDC
  //   0.04% CL50 (tickSpacing 50). NFT застейкан в gauge в той же транзакции, поэтому ownerOf(NFT) = gauge,
  //   а не кошелёк: баланс NFT ищем через gauge.stakedValues(wallet). Застейканная позиция получает эмиссию AERO,
  //   комиссии свопов не получает (unstakedFee пула 50%). Адреса сверены по RPC Arc 05.11.2026.
  aeroNPMArc: '0x4857db576ee0e45f10525ec59527bfd10beec60b',   // pool.nft()
  aeroPoolArc: '0xAd5eea00214715cce97cdc4D0D13E9Ee2B57EacE',  // WETH/USDC CL50
  aeroGaugeArc: '0xd74d3b50d21365243fb4d9b9acf29b804ca0c3f3', // pool.gauge(); earned(address,uint256[]) → AERO
  WETH_ARC: '0x128cc466b61f542da60c70e3aa11c10e19b84edb',
  USDC_ARC: '0x3600000000000000000000000000000000000000',     // native USDC как ERC20 (6 знаков), это же gas-токен Arc
  aeroPositionTokenId: null, // ЗАКРЫТА 05.12.2026 (была #18771): ETH −43.1% от цены открытия, 5.731837 WETH → залог Aave
  aeroClmmStaked: false,
  aeroClmmCostBasis: 0, // ЗАКРЫТА 05.12.2026 (cost был 11886.72). 1.889296 WETH × $2,419.39 (цена пула на блоке депозита 29664255) + 7,315.77 USDC
  aeroClmmEntryDate: '2026-11-05',
  aeroClmmFeesSince: '2026-12-03T16:19:00Z', // первый сбор наград AERO 03.12.2026 (849.9494 AERO, время приблизительное, до 16:22 UTC); до этого считали от депозита 2026-11-05T11:55:45Z (Arc block 29664255, tx 0x9aeaf14b)
  aeroClmmEntryTxHash: '0x9aeaf14b850e3501d382e5f09a9175ba67bd0da2d6d89b27e698ce2ee7104827',
  aeroClmmPair: 'WETH/USDC',
  aeroClmmTickSpacing: 50,
  aeroClmmFeePct: 0.04,
  aeroClmmRangeLow: 1498.23,  // tick −203200
  aeroClmmRangeHigh: 3219.56, // tick −195550
  aeroClmmEntryWETH: 1.889296,
  aeroClmmEntryUSDC: 7315.771065,
  aeroClmmEntryETHPrice: 2419.39,
  aeroCoingeckoId: 'aerodrome-finance', // цена AERO для оценки эмиссии
  // Pendle PT-reUSDe (Ethereum mainnet)
  pendlePT_reUSDe: '0xb47e4d803e3bc8bc3c1544bfdf0edb029a6ad120', // PT-reUSDe-20MAY2027, куплен 11.12.2026 за 20,537 USDC (tx 0x3939a391). Прежний PT-reUSDe-10DEC2026 0x2ae4f59e…0205 продан 11.12.2026
  pendlePT_reUSDe_decimals: 18,
  pendlePT_reUSDe_expiry: '2027-05-20',
  // ВНИМАНИЕ: дублирует positions['pt-reusde-dec'].costBasis — при каждой докупке PT обновлять ОБА поля (13.09.2026 забыл — карточка показала DCA как прибыль +22%).
  pendlePT_reUSDe_costBasis: 20537, // 11.12.2026: 20,537 USDC → 21,907.52 PT-reUSDe-20MAY2027 (30% Stability, фикс, уровень −70%). Прежняя позиция ЗАКРЫТА 11.12.2026: свои 69,675.32 PT проданы за 68,457.06 USDC (tx 0x95eeca53), cost был 64,765.49, realized +3,691.57 (см. realizedPnL). История cost: Roll over $36,000.44 + докупка $9,983.39 (2026-06-27) + DCA июль $8,700 (2026-07-19, tx 0xd9ade62f) + DCA сентябрь $10,081.66 (2026-09-13, tx 0x5535124e). Итого 69,675.32 PT своих. Старый PT-25JUN погашен, realized +913.30 (см. realizedPnL).
  // Pendle API for PT price
  pendleMarketId: '0x899b60ae42ae741644bfad6040b4d26042ffaa68', // рынок PT-reUSDe-20MAY2027 (прежний 10DEC2026: 0x90b70c40…737a)

  // ======= РАЗДЕЛЕНИЕ PT: свои (Stability) vs заёмные (резерв Yield Zone) =======
  // Методичка (capital-growth.md): заёмные средства делятся 40% GM / 30% CLMM /
  //   «30% → стейбл-стратегии (ТЕ ЖЕ, что в Stability Zone — резерв на докупку диапазонов)».
  // Инструмент тот же, ЗОНА другая. Один PT-токен может лежать в двух зонах одновременно:
  //   разделяет их не токен, а происхождение денег (свои vs заёмные).
  // Это принципиально: 70/30 считается ТОЛЬКО от своих. Заёмный PT в Stability не входит,
  //   иначе дашборд решит, что цель достигнута, хотя она не достигнута.
  // Триггер −30% «30% всей Stability → GM» тоже считается от СВОЕЙ части.
  // ЗАПОЛНЯТЬ только после покупки PT на заёмные USDC. Пока 0 — весь PT считается своим.
  ptBorrowed: {
    qty: 0,          // ЗАКРЫТО 11.12.2026: было 23,326.17 PT (куплены на заёмные 2026-09-01), проданы за 23,022.79 USDC (tx 0x3310d908) → 0.49111845 WBTC в залог
    cost: 0,         // было 22,379 заёмных USDC; realized +643.79 (см. realizedPnL)
    date: '2026-09-01',
    txHash: '0xe9f39504014c96f4edaefb163265b3c506f66ba79a54c4dfc9cb6ee2dc1629b2',      // Arbitrum: USDC out
    txHashDest: '0xb3331bfd410b13261e49856c0a3deec3f368b223b3258960635ace0456cef0a9',  // Ethereum: PT in
    note: 'Резерв Yield Zone (30% по сплиту 40/30/30). Effective Fixed APY 17.79%, погашение 10.12.2026 ≈ $23,326 (+$947).'
  },

  // Target allocation (own capital)
  targetGrowth: 70,
  targetStability: 30,

  // ======= POSITIONS (source of truth — entry data) =======
  positions: [
    // Growth Zone — Aave Collateral
    { id: 'eth-lp1', zone: 'growth', asset: 'ETH', label: 'ETH (LP1)', qty: 10.81469524, qtyBefore1205: 18.28907466, qtyBefore1203: 25.3217, entryPrice: 4838, entryDate: '2024-11-15', protocol: 'Aave v3', chain: 'Arbitrum', note: 'Первый залог на Aave' },
    { id: 'eth-lp2', zone: 'growth', asset: 'ETH', label: 'ETH (LP2)', qty: 6.11655522, qtyBefore1205: 10.34390084, qtyBefore1203: 14.3214, entryPrice: 3875, entryDate: '2025-02-10', protocol: 'Aave v3', chain: 'Arbitrum', note: 'Второй транш ETH в залог' },
    { id: 'eth-sep', zone: 'growth', asset: 'ETH', label: 'ETH (отдельный)', qty: 5.24255417, qtyBefore1205: 8.8658499, qtyBefore1203: 12.275, entryPrice: 2022, entryDate: '2025-08-20', protocol: 'Aave v3', chain: 'Arbitrum', note: 'Докупка ETH по $2,022' },
    { id: 'eth-dca-0606', zone: 'growth', asset: 'ETH', label: 'ETH (DCA 05.06.2026)', qty: 2.7494901, qtyBefore1205: 4.64975005, qtyBefore1203: 6.4377, entryPrice: 1551.8, entryDate: '2026-06-05', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0xf5968bc9951845dc30f8959a79dd60306fb3f47f4dd981fdfb9de5af9b298d14', note: 'Ранний DCA $10K: USDT Bybit → 6.44412 ETH @ $1,551.8 → вывод Arbitrum (0xb4876897, дошло 6.4377 после фи) → залог Aave. Усреднение ETH вниз.' },
    { id: 'btc-native-1', zone: 'growth', asset: 'BTC', label: 'BTC (слой 1, 18.12.2025)', qty: 0.02361933, entryPrice: 86064.95, entryDate: '2025-12-18', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: 'd071ca740319d8202adb8c940d17505458f79b0ad9ea61a66cf1c5b22bc31795', note: 'Первый слой BTC (врапнут в WBTC и заведён в залог Aave 2026-06-05)' },
    { id: 'btc-native-2', zone: 'growth', asset: 'BTC', label: 'BTC (слой 2, 20.03.2026)', qty: 0.00773753, entryPrice: 69871.45, entryDate: '2026-03-20', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '77eaa827a091f8a9c623401bacd3bbd3621f22c15d316fb53b6915ced350aeb7', note: 'Второй слой BTC — за час до запуска CGS-цикла' },
    { id: 'btc-native-3', zone: 'growth', asset: 'BTC', label: 'BTC (слой 3, 19.05.2026)', qty: 0.00802941, entryPrice: 76952.21, entryDate: '2026-05-19', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '091bff4b9a93613c4c3003ba18e235b006676342e7b71bd7e98288e1d5a58bc9', note: 'Третий слой BTC (врапнут в WBTC и заведён в залог Aave 2026-06-05)' },
    { id: 'wbtc-gmcycle', zone: 'growth', asset: 'BTC', label: 'WBTC (GM-цикл, 05.06.2026)', qty: 0.2634, entryPrice: 60700, entryDate: '2026-06-05', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x0bceb866fcb2bb231d51dc26860afb0fde98111aa871405814600cbed910c2bd', note: 'BTC снят из GM-цикла (catch-up −7%/−15%) → залог Aave. ~$60.7K. Накопление BTC по Capital Growth.' },
    { id: 'btc-dca-0719', zone: 'growth', asset: 'BTC', label: 'BTC (DCA слой 4, 19.07.2026)', qty: 0.0299041, entryPrice: 64386, entryDate: '2026-07-19', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x556403106b6b32a25ca9c2b593b91d5435a28c4fd06e7ec9a892172f0f8fac1c', note: 'DCA июль часть 2: 1,925.40 USDT → 0.0299041 WBTC @ $64,386 (CoW Swap, tx 0x27c36d38) → supply Aave (18:19 UTC). Итого WBTC в Aave: 0.332246. Излишек Stability над 30% → в BTC по приоритету Capital Growth.' },
    { id: 'btc-dca-0814', zone: 'growth', asset: 'BTC', label: 'BTC (DCA слой 5, 14.08.2026)', qty: 0.1586343, entryPrice: 63038, entryDate: '2026-08-14', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x2c99508ea21f90a7ba7beb1341892f70fb9d59644935cb0c7042062b1318ed63', note: 'DCA август $10K: 10,000.000348 USDT0 → 0.1586343 WBTC @ $63,038 (CoW Swap, tx 0x9f19dd91, 18:42:53 UTC) → supply Aave (18:44:06 UTC). Итого WBTC в Aave: 0.4908933. Stability была ровно 30% → весь DCA в Growth, 100% BTC (доля BTC в Growth 16.2% → 22.2%).' },
    { id: 'wbtc-gmcycle-1101', zone: 'growth', asset: 'BTC', label: 'WBTC (GM-цикл −7%, 01.11.2026)', qty: 0.06106155, entryPrice: 78015, entryDate: '2026-11-01', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x9b8710df6bd0574016bb77a4cbe2a5e6e36aba270fee7783a3247b728c527832', note: 'Триггер −7% от entry $2,482.31 (ETH $2,267, −8.7%): продано 3,690 GM BTC/USD в Pair mode (tx 0x9189abc1) → 0.06106155 WBTC → supply Aave 17:34:27 UTC. BTC ~$78,015. Итого WBTC в Aave: 0.5519821. Слой накопления BTC по Capital Growth.' },
    { id: 'wbtc-gmcycle-1111', zone: 'growth', asset: 'BTC', label: 'WBTC (GM-цикл −15%, 11.11.2026)', qty: 0.08624635, entryPrice: 73679, entryDate: '2026-11-11', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x7866ba2d3141395c7df03e4ab1147b3f092740a88bc365e5f0a0a4c6a1849280', note: 'Триггер −15% от entry $2,482.31 (ETH $2,061, −17.0%; пробит в ночь на 11.11): продано 2,617.76 GM BTC/USD (70% остатка) Single → 0.08624635 WBTC (GMX price impact +0.038%) → supply Aave 03:44:05 UTC. BTC $73,679. Итого WBTC в Aave: 0.63822845. Слой накопления BTC по Capital Growth.' },
    { id: 'weth-gmcycle-1111', zone: 'growth', asset: 'ETH', label: 'WETH (GM-цикл −15%, 11.11.2026)', qty: 2.3111214, qtyBefore1205: 3.90841081, qtyBefore1203: 5.41129651, entryPrice: 2060.8, entryDate: '2026-11-11', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0x595003687a4bf8785bccca1f28a38f8c5b802c4ae452a84074927e4612fcb32f', note: 'Триггер −15%: продано 6,343.42 GM ETH/USD (70% остатка) Single → 5.41129651 WETH (price impact −0.044%) → supply Aave 03:43:34 UTC @ ETH $2,060.8. ETH остаётся ETH (решение 05.11: конвертация в BTC только на росте). Итого WETH в Aave: 63.8593. HF 1.47 → 1.57 (WETH) → 1.63 (WBTC).' },
    { id: 'btc-dca-1113', zone: 'growth', asset: 'BTC', label: 'BTC (DCA слой 6, 13.11.2026)', qty: 0.14420694, entryPrice: 69345, entryDate: '2026-11-13', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x15f124b75342b269413990b89e3534f053057be7edfd9bfc12f50c533186544d', note: 'DCA ноябрь $10K (DCA #9): 10,000 USDT0 → 0.14420694 WBTC @ $69,345 all-in (CoW Swap, tx 0xf7d95e9e, 12:37:55 UTC) → supply Aave (12:38:19 UTC). Итого WBTC в Aave: 0.78243838. ETH $1,960 (−21% от entry), BTC $69.4K. Stability 34% ≥ цели 30-35% → DCA в Growth, 100% BTC (цель накопления BTC). План «пожарный слой USDC в Aave» от 05.11 отменён 13.11: пропорция уже на 65/35, задержка действия −30% до 10.12 допустима; аварийное правило: HF < 1.35 → продать PT, погасить до HF 1.5.' },
    { id: 'weth-gmcycle-1115', zone: 'growth', asset: 'ETH', label: 'WETH (GM-цикл −30%, 15.11.2026)', qty: 0.5257413, qtyBefore1205: 0.88909781, qtyBefore1203: 1.230979070263033, entryPrice: 1777.48, entryDate: '2026-11-15', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0xa110a8c24776d9bc9778f10fca42dc248e996b7457c421b9340ae9930428c307', note: 'Триггер −30% по часам ETH ($1,737.62 от entry $2,482.31; минимум ETH $1,711 в 01:45 UTC): продано 1,340 GM ETH/USD = остаток 2,718.62 × доля ETH в пуле 49.3% Single (ордер 0xc4e8c641 02:14:40, исполнение 0xf2dfce09 02:14:44 UTC, price impact −0.050%, fee 0) → 1.230979 WETH @ $1,777.48 → supply Aave 02:15:54 UTC, 81% LTV (не e-mode). WETH в Aave 63.865 → 65.096. HF 1.48 → 1.50.' },
    { id: 'wbtc-gmcycle-1203', zone: 'growth', asset: 'BTC', label: 'WBTC (GM-цикл −30% BTC, 03.12.2026)', qty: 0.02158445, entryPrice: 54228, entryDate: '2026-12-03', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0xe7bd4effb4314f0b6fed9af68c11e848341483b028740b6f96596ba4a601e9ec', note: 'Триггер −30% по часам BTC ($55,373 от entry $79,104.69; BTC $54.2K, −31.4%, за сутки −9.4%): продано 556 GM BTC/USD = остаток 1,121.90 × доля BTC в пуле 49.6% Single (ордер 0x1fffe87b 15:47:58, исполнение 0x1e89633f 15:48:02 UTC, price impact −0.014%, fee 0) → 0.02158445 WBTC @ ~$54,228 → supply Aave 15:48:59 UTC. WBTC в Aave 0.78244398 → 0.80402843. HF 1.33 → 1.345.' },
    { id: 'btc-swap-1203', zone: 'growth', asset: 'BTC', label: 'WBTC (ETH → BTC, транш 1, 03.12.2026)', qty: 0.48109362, entryPrice: 55000.01, entryDate: '2026-12-03', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x68a15935094ab26a940eebf375e034ff1c26569a07a1feabce1909bca7876e9e', note: '1-й транш перехода ETH → BTC (решение 1): обмен залога в Aave (CoW), 18.2 WETH → 0.53535794 WBTC all-in, 16:04:36 UTC, tx 0x68a15935. Курс обмена 1 ETH = 0.029415 BTC (рынок: ETH $1,617.84, BTC $54,821, 1 ETH = 0.029512 BTC; в плановую дату 16.11 было 0.027937). ETH-лоты списаны пропорционально (все лоты × 0.722269), средняя цена ETH не изменилась. Доля от своих ETH-лотов и лотов комиссий CLMM.' },
    { id: 'wbtc-gmcycle-swap-1203', zone: 'growth', asset: 'BTC', label: 'WBTC (ETH → BTC, транш 1, доля GM-циклов)', qty: 0.05426432, entryPrice: 55000.01, entryDate: '2026-12-03', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x68a15935094ab26a940eebf375e034ff1c26569a07a1feabce1909bca7876e9e', note: 'Часть 1-го транша ETH → BTC, пришедшая из заёмных ETH-лотов GM-циклов (1.8448 ETH из 18.2). Долг по ним остаётся.' },
    { id: 'btc-clmm-fees-1203', zone: 'growth', asset: 'BTC', label: 'WBTC (награды AERO + комиссии Uniswap, 03.12.2026)', qty: 0.00977463, entryPrice: 54096, entryDate: '2026-12-03', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x94a1de15c0d66bcd41d3512d08e1e3adb06e749ff8857160e730af2757c5ddf2', note: 'Доход Yield в BTC в залог (Уроки 2-3: прибыль Yield → BTC → залог). 0.00581789 WBTC = 849 AERO наград Aero #18771 за 28 дней: Jumper/LI.FI, Base tx 0xc2f6a5c7 (849 AERO → 0.1952 WETH, $315.65) → Arbitrum 0.19515650 WETH (0xc5def8e7, 17:05:07 UTC) → WBTC (0xbcb874f7, 17:09:13 UTC; первый проход довёз WETH, обмен в WBTC прошёл с повтора). 0.00208343 WBTC = 0.07 ETH из комиссий Uniswap #5150479 (Base → Arbitrum, 0x3bfb6e16, 17:10:29 UTC). 0.00187331 WBTC = 100 USDC из тех же комиссий (обмен в Arbitrum через Jumper, 0x4c2baa97, 17:42:46 UTC). Supply Aave 17:34:49 UTC (0.01067547 вместе с лотом сдачи Arc) и 17:43:19 UTC (0.00187331, tx 0x85cc15bb).' },
    { id: 'wbtc-gmcycle-arcidle-1203', zone: 'growth', asset: 'BTC', label: 'WBTC (сдача USDC с Arc, заёмные Yield)', qty: 0.00277415, entryPrice: 54431, entryDate: '2026-12-03', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x94a1de15c0d66bcd41d3512d08e1e3adb06e749ff8857160e730af2757c5ddf2', note: '151 USDC с кошелька Arc (сдача от открытия Aero 05.11, заёмные Yield) → 0.00277415 WBTC в Arbitrum через Aero Trade Across Networks (0x6b34ac25, 16:29:10 UTC, комиссия $0.68). Supply Aave 17:34:49 UTC. Не GM-цикл: id с gmcycle только чтобы лот считался заёмным. На Arc оставлено ~8 USDC на газ.' },
    { id: 'weth-clmm-close-1205', zone: 'growth', asset: 'ETH', label: 'WETH (закрытие CLMM Uniswap + Aero, заёмные Yield, 05.12.2026)', qty: 6.52965086, qtyBefore1205: 11.0425, entryPrice: 1366, entryDate: '2026-12-05', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0x34df79b45eaaafb8ffc78c002dc633bd16574959be4bf1af84512868eb91185a', note: 'Обе CLMM ETH/USDC вышли из диапазона вниз и стали 100% ETH (ETH $1,366, −45% от entry; HF 1.11). Закрыты по стопу −30% от цены открытия (Урок 4, решения 11-12): Uniswap #5150479 5.621294 WETH + комиссии 0.008992 ETH, Aero #18771 5.731837 WETH. Мосты в Arbitrum, supply 11.0425 ETH в Aave 01:46:10 UTC (включая 0.0016 ETH старого остатка). По дороге потеряно ≈0.322 ETH, почти всё на маршруте из Arc. Деньги заёмные (Yield): долг по ним остаётся. HF 1.11 → 1.25.' },
    { id: 'weth-gmcycle-1205', zone: 'growth', asset: 'ETH', label: 'WETH (GM ETH закрыт по HF < 1.3, 05.12.2026)', qty: 0.85934204, qtyBefore1205: 1.45326062, entryPrice: 1362, entryDate: '2026-12-05', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0xa8df1b3055b3e5d4ec34b007ba15c83c8cf44ef9380a742a79963f21494e74a2', note: 'Правило HF < 1.3 (Урок 4): продан весь остаток GM ETH/USD 1,378.6156 GM Single → 1.45326062 WETH (исполнение 0xb64d82c3, 01:58:56 UTC) → supply Aave 01:59:43 UTC. Заёмные (Yield).' },
    { id: 'wbtc-gmcycle-1205', zone: 'growth', asset: 'BTC', label: 'WBTC (GM BTC закрыт по HF < 1.3, 05.12.2026)', qty: 0.02481769, entryPrice: 43300, entryDate: '2026-12-05', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x85e162f546380f542699390562b3ae65b4cb6625454f0f9e7c90368bab324c73', note: 'Правило HF < 1.3 (Урок 4): продан весь остаток GM BTC/USD 565.901 GM Single → 0.02481769 WBTC (исполнение 0x57f11ac9, 01:58:32 UTC) → supply Aave 01:59:23 UTC. Заёмные (Yield).' },
    { id: 'btc-dca-1205', zone: 'growth', asset: 'BTC', label: 'BTC (DCA слой 7, досрочный, 05.12.2026)', qty: 0.1158591, entryPrice: 43156, entryDate: '2026-12-05', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x1b52a70b41cdcc4ad66fc8750e9f9076386960c0b7f20506dda84c83e6b0fb48', note: 'Досрочный DCA #10 на обвале (BTC $43.1K, −45.5% от entry): 4,992.80 USDC с Bybit (0xc84909bb, 01:55:30 UTC) → CoW Swap 0.1158591 WBTC @ $43,094 (0x9fd89181, 02:02:49 UTC) → supply Aave 02:03:28 UTC. Свои деньги. Советник предлагал погасить ими займ (HF 1.34 против 1.31), Алекс выбрал BTC.' },
    { id: 'btc-swap-1205', zone: 'growth', asset: 'BTC', label: 'WBTC (ETH → BTC, транш 2, 05.12.2026)', qty: 0.54861251, entryPrice: 43639.88, entryDate: '2026-12-05', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x84cc3c3baa6b8b34a35aa5fc0f9e38baa4f4bfac1297e84f0f7e24cd0b3f5404', note: '2-й транш перехода ETH → BTC (решения 1 и 17): обмен залога в Aave, 24.45 WETH → 0.77166744 WBTC, 03:08:09 UTC. Курс обмена 1 ETH = 0.031561 BTC (1 BTC = 31.68 ETH), на 7.3% лучше транша 1 (0.029415). Сделан досрочно по правилу «курс на 5% и более лучше предыдущего транша». Здесь доля из своих ETH-лотов.' },
    { id: 'wbtc-gmcycle-swap-1205', zone: 'growth', asset: 'BTC', label: 'WBTC (ETH → BTC, транш 2, доля заёмных лотов)', qty: 0.22305493, entryPrice: 43639.88, entryDate: '2026-12-05', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x84cc3c3baa6b8b34a35aa5fc0f9e38baa4f4bfac1297e84f0f7e24cd0b3f5404', note: 'Часть 2-го транша ETH → BTC, пришедшая из заёмных ETH-лотов (GM-циклы и закрытые CLMM): 7.0674 ETH из 24.45. Долг по ним остаётся.' },
    { id: 'eth-clmm-fees-0719', zone: 'growth', asset: 'ETH', label: 'ETH (CLMM fees 07.2026)', qty: 0.15093431, qtyBefore1205: 0.2552498, qtyBefore1203: 0.3534, entryPrice: 1867.45, entryDate: '2026-07-19', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0x6d0866a9d19659dfe95899ec7618167286823a7f7988ee0c3c16417cb21179a2', note: 'Собранные комиссии CLMM #5150479 (0.185893 ETH + 312.66 USDC), USDC свапнут в ETH @ ~$1,867 (tx 0x504fc8f7). Лежали на Base до 13.09.2026, затем Across → Arbitrum → залог Aave (tx 0x558c4a71).' },
    { id: 'eth-clmm-fees-0913', zone: 'growth', asset: 'ETH', label: 'ETH (CLMM fees 09.2026)', qty: 0.07667155, qtyBefore1205: 0.1296617, qtyBefore1203: 0.17952, entryPrice: 2514, entryDate: '2026-09-13', protocol: 'Aave v3', chain: 'Arbitrum', txHash: '0x558c4a712773a883c2a75b160752b5dff8a4d708b6fb9b9c8fe288a05c3e270a', note: 'Комиссии CLMM #5150479 за 55.4 дн (APR 12.6%): 0.08986 ETH + 224.81 USDC ≈ $451 (collect 0x0cb5f751). USDC свапнут в 0.08966 ETH @ $2,507 (tx 0x22f84469). Всё → Across → Arbitrum → залог Aave. Прибыль Yield → Growth, без продажи крипты.' },
    // Yield Zone — Borrowed stables
    // ЗАКРЫТА 05.12.2026: { id: 'gm-btc', zone: 'yield', asset: 'GM-BTC/USD', label: 'GM BTC/USD', costBasis: 1202.71, qty: 565.901, entryDate: '2026-06-05', protocol: 'GMX v2', chain: 'Arbitrum', txHash: '0x7123e5f0d9ed9fb11c206ee714b42a3c37bad78bb9d6d38fb2e1925a56341bc8', txHashSell: '0x9189abc1201adc1ab26892d38a46df3b5c0db59a57cff4acae0aa2d0d777e0e1', txHashSell2: '0x284d830ad2aea696494286e0dcc1df072dc04fbb8de43773a06764dc8e90c554', txHashSell3: '0x1e89633f690aaf7a265be36a917eb247443313243b39b6822f280cae881598da', note: 'Откуп GM после CGS-цикла (15,796.75 USDC → 7,432 GM). 2026-11-01 триггер −7%: продано 3,690 GM Pair → 0.06106155 WBTC в залог + 4,441.59 USDC → GM ETH. 2026-11-11 триггер −15%: продано 2,617.76 GM (70% остатка) Single → 0.08624635 WBTC в залог Aave. 2026-12-03 триггер −30% по часам BTC ($55,373): продано 556 GM (остаток × доля BTC 49.6%) Single → 0.02158445 WBTC в залог Aave. Остаток 565.90 GM, cost basis $1,202.71, ждёт −50% по BTC ($39,552).' },
    // ЗАКРЫТА 05.12.2026: { id: 'gm-eth', zone: 'yield', asset: 'GM-ETH/USD', label: 'GM ETH/USD', costBasis: 2575.36, qty: 1378.6156, txHashSell2: '0xf2dfce09c5059fe1ae804434c48fe2189abac5baa3ab79f9df6388ed8390c341', entryDate: '2026-09-01', protocol: 'GMX v2', chain: 'Arbitrum', txHash: '0x7ddace69edb0680a19aa14af27f5094b22a7fa8f46cfcf4d2924c316eb60e18b', txHash2: '0xe458af6e9273e1fb6e912e07d665f023a4789d86eb6bdc9a3b373e97a7516a85', txHashSell: '0xa4747382f105f1beff29ba80f2eacc70abc7ccee53bd6c51869533697eb6ebcd', note: 'Переоткрыта 2026-09-01 (12,487 USDC → 6,646.8978 GM) + докупка 2026-11-01 (4,441.59 USDC → 2,415.1377 GM), итого 9,062.0355 GM, cost $16,928.59. 2026-11-11 триггер −15%: продано 6,343.42 GM (70% остатка) Single → 5.41129651 WETH в залог Aave. Остаток 2,718.6155 GM, cost basis $5,078.58. 2026-11-15 триггер −30% по часам ETH: продано 1,340 GM (остаток × доля ETH 49.3%) Single → 1.230979 WETH в залог Aave. Остаток 1,378.6156 GM (долларовая часть), cost $2,575.36, ждёт −50% ($1,241.16).' },
    { id: 'wbtc-gmcycle-pt-1211', zone: 'growth', asset: 'BTC', label: 'WBTC (заёмные из PT-reUSDe, 11.12.2026)', qty: 0.49111845, entryPrice: 46878.28, entryDate: '2026-12-11', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0x039a5ebcff2ae08813fc4e6dab2cb458932886023f6a392c7a8ebeae73beb662', note: 'Решение 13 плана (HF после ≥ 1.5): заёмные 23,326.17 PT-reUSDe-10DEC проданы за 23,022.788707 USDC (0x3310d908, 06:43:47 UTC) → Jumper / LI.FI Intents (0x9cf9aba1, 06:48:11 UTC, комиссия LI.FI 4.60 USDC внутри цены) → 0.49111845 WBTC в Arbitrum (0x1999ff4e, 06:48:44 UTC), all-in $46,878.28 → supply Aave 06:49:00 UTC. Не GM-цикл: id с gmcycle только чтобы лот считался заёмным. HF 1.405 → 1.615.' },
    { id: 'btc-dca-1213', zone: 'growth', asset: 'BTC', label: 'BTC (DCA слой 8, 13.12.2026)', qty: 0.10428393, entryPrice: 47946.03, entryDate: '2026-12-13', protocol: 'Aave v3 (WBTC)', chain: 'Arbitrum', txHash: '0xcb4759c378c01d56bf0635901645757595214489d9fbe334db114f1d36c20f47', note: 'DCA #11 (решение 19 плана: Stability 43% при цели 30%, новые деньги в BTC в залог): 5,000 USDT с Bybit (0xff8da759, 01:58:46 UTC) → CoW Swap 0.10428393 WBTC @ $47,946.03 all-in (0x3b8774aa, 02:00:48 UTC) → supply Aave 02:02:03 UTC. Свои деньги. HF 1.643 → 1.689, LTV 50.2% → 48.9%.' },
    // ЗАКРЫТА 11.12.2026: { id: 'pt-borrowed-reserve', zone: 'yield', asset: 'PT-reUSDe', label: 'PT-reUSDe (резерв на заёмные)', costBasis: 22379, qty: 23326.17, entryDate: '2026-09-01', protocol: 'Pendle', chain: 'Ethereum', txHash: '0xe9f39504014c96f4edaefb163265b3c506f66ba79a54c4dfc9cb6ee2dc1629b2', note: 'Резерв 30% Yield Zone на заёмные USDC. Cross-chain zap Arbitrum→Ethereum. Effective Fixed APY 17.79%. ЗОНА YIELD, не Stability — см. CONFIG.ptBorrowed.' },
    // Прошлая GM ETH/USD закрыта 2026-05-19 → мигрировала в Uniswap v3 CLMM на Base
    // ЗАКРЫТА 05.12.2026: { id: 'uniswap-clmm-eth-usdc-base', zone: 'yield', asset: 'Uniswap-v3-ETH/USDC', label: 'Uniswap v3 CLMM #5150479', costBasis: 10963, entryDate: '2026-05-19', protocol: 'Uniswap v3', chain: 'Base', tokenId: 5150479, feeBips: 3000, rangeLow: 1504.23, rangeHigh: 3203.50, openETHPrice: 2115.55, clmmStopPrice: 1480.89, entryETH: 2.817, entryUSDC: 5003.5, note: 'Миграция из GM ETH/USD: GMX exit → Mayan bridge Arb→Base → swap USDC→ETH → Uniswap v3 0.3% диапазон $1504-$3203 (вход $21,926: 5.634 WETH + 10,007 USDC). 05.11.2026: снято 50% ликвидности (1.8208 WETH + 7,262.14 USDC ≈ $11,683, tx 0xdbc80c57) → тест Aero WETH/USDC CL50. Cost basis остатка $10,963.' },
    // Вторая половина CLMM: Aero (Slipstream) WETH/USDC 0.04% CL50 на Arc, застейкана в gauge — тест 3 недели против Uniswap Base
    // ЗАКРЫТА 05.12.2026: { id: 'aero-clmm-weth-usdc-arc', zone: 'yield', asset: 'Aero-CL-WETH/USDC', label: 'Aero CL50 WETH/USDC #18771 (Arc)', costBasis: 11886.72, entryDate: '2026-11-05', protocol: 'Aero CL (Slipstream)', chain: 'Arc', tokenId: 18771, tickSpacing: 50, feePct: 0.04, rangeLow: 1498.23, rangeHigh: 3219.56, openETHPrice: 2419.39, clmmStopPrice: 1693.57, entryETH: 1.889296, entryUSDC: 7315.771065, staked: true, txHash: '0x9aeaf14b850e3501d382e5f09a9175ba67bd0da2d6d89b27e698ce2ee7104827', note: 'Половина Uniswap CLMM ($11,683 + комиссии $427 = $12,110 на Base) → мосты Base→Arc (WETH через Relay, USDC через CCTP) → депозит 1.889296 WETH + 7,315.77 USDC = $11,886.72 @ ETH $2,419.39 (11:55:45 UTC, Arc block 29664255). NFT #18771 застейкан в gauge в той же tx: доход = эмиссия AERO (CoinGecko цена), комиссий свопов нет. Диапазон $1,498.23-$3,219.56 (ticks −203200/−195550). Остаток на кошельке Arc: 0.004335 WETH + 160.19 USDC (заёмные, Yield). Правила: AERO собирать раз в неделю → BTC в залог; за 3% до нижней границы (ETH ≤ $1,543) анстейк + второй диапазон из резерва (после 10.12); стоп −30% от цены открытия этой позиции: $1,693.57 (исправлено 15.11.2026, было «−30% по ETH закрывает оба CLMM»).' },
    // Stability Zone — Own stables
    // ЗАКРЫТА 11.12.2026 (продано 69,675.32 PT за 68,457.055512 USDC, tx 0x95eeca53; USDC на кошельке Ethereum, раскладка Stability впереди): { id: 'pt-reusde-dec', zone: 'stability', asset: 'PT-reUSDe', label: 'PT-reUSDe-10DEC2026', costBasis: 64765.49, qty: 69675.32, entryDate: '2026-06-27', protocol: 'Pendle', chain: 'Ethereum', txHash: '0x5f9793c2af049bf7f57c32efd9d151cbe8cf7adddcc6441ec55ba6376dd55d4b', txHash2: '0xfbd82bffc416b115bfe700147edca59a07c2a4907596ceb3d003d6c878441607', txHash3: '0xd9ade62f97624b6c7c204ba22e548861b616f8106678b5e20cb0d4a4e803fa16', note: 'Roll over PT-25JUN→10DEC (38,514.4 PT, $36,000.44, tx 0x5f9793c2) + докупка idle-стейблов (+11,307.3 PT, $9,983.39, tx 0xfbd82bff) + DCA июль (+9,389.43 PT, $8,700 USDT0 Arb cross-chain zap @ $0.9266, tx 0xd9ade62f, 2026-07-19). + DCA сентябрь (+10,464.19 PT, $10,081.66 USDT0 Arb cross-chain zap @ $0.9635, tx 0x5535124e → 0xa12497e8, 2026-09-13). Итого 69,675.32 PT своих. Погашение 10.12.2026 ≈ $69,675.' },
    { id: 'pt-reusde-may27', zone: 'stability', asset: 'PT-reUSDe', label: 'PT-reUSDe-20MAY2027', costBasis: 20537, qty: 21907.520178722538, entryDate: '2026-12-11', protocol: 'Pendle', chain: 'Ethereum', txHash: '0x3939a391fbe03fa7ef86c9d14f36f48f54fa586751d5fcf6971cf7aaff6da06b', note: '30% Stability в фиксе (уровень −70%). 20,537 USDC → 21,907.52 PT (07:57:35 UTC), effective fixed APY 12.31% по курсу Re; к 20.05.2027 номинал $21,907.52 (+$1,370.52). Выход в мае: перекладка в следующий срок или ждать закрытия скидки, не продавать в первые дни.' },
    { id: 'gm-btc-own', zone: 'stability', asset: 'GM-BTC/USD', label: 'GM BTC/USD (свои, триггер BTC −30%)', costBasis: 20531.75, qty: 10437.981032, entryDate: '2026-12-11', protocol: 'GMX v2', chain: 'Ethereum (токен), пул в Arbitrum', txHash: '0x7e1a99c2662236770dad8179e6ecf3cdf9e36ad79a611262dcad138d0f0826a8', note: '30% Stability → GM BTC/USDC по триггеру BTC −30% (сработал 03.12, отложен до выхода из PT). Куплено из Ethereum: 20,537 USDC отправлено, в пул зашло 20,331.75, 205.25 USDC осталось на счёте GMX.' },
    { id: 'morpho-usdg-premium', zone: 'stability', asset: 'USDG', label: 'Morpho Gauntlet USDG Premium', costBasis: 27377.12, qty: 27377.120119, entryDate: '2026-12-11', protocol: 'Morpho', chain: 'Arbitrum', txHash: '0x7a4f292b187a3250e140f7bf8bc7a0db5cbf998f0102ed86ad1bc2680914d7c4', note: '40% Stability, ликвидный резерв под триггер BTC −50% ($39,552). Хранилище 0x390c1bb0…BCfa, доли 13,627.301275. Ставка на входе 7.79% (3.29% проценты + 4.50% награды ARB). Экспозиция: около 90% под залог syrupUSDG, 10% GLV.' },
  ],

  // ======= TRANSACTION HISTORY =======
  history: [
    { date: '2024-11-15', type: 'deposit', asset: 'ETH', external: true, amount: 25.3217, price: 4838, usd: 122506, zone: 'growth', note: 'LP1 — первый залог ETH на Aave' },
    { date: '2025-02-10', type: 'deposit', asset: 'ETH', external: true, amount: 14.3214, price: 3875, usd: 55495, zone: 'growth', note: 'LP2 — второй транш ETH в залог' },
    { date: '2025-08-20', type: 'deposit', asset: 'ETH', external: true, amount: 12.275, price: 2022, usd: 24820, zone: 'growth', note: 'Докупка ETH по $2,022 в залог' },
    { date: '2025-12-18', type: 'buy', asset: 'BTC', external: true, amount: 0.02361933, price: 86064.95, usd: 2032.80, zone: 'growth', txHash: 'd071ca740319d8202adb8c940d17505458f79b0ad9ea61a66cf1c5b22bc31795', note: 'BTC слой 1 → холодный кошелёк bc1qn576...' },
    { date: '2026-03-20', type: 'buy', asset: 'BTC', external: true, amount: 0.00773753, price: 69871.45, usd: 540.63, zone: 'growth', txHash: '77eaa827a091f8a9c623401bacd3bbd3621f22c15d316fb53b6915ced350aeb7', note: 'BTC слой 2 → холодный кошелёк (07:46 UTC, за час до GM)' },
    { date: '2026-03-20', type: 'deposit', asset: 'ETH', external: true, amount: 11.33941672, price: 2137.45, usd: 24238.16, zone: 'growth', chain: 'Ethereum', txHash: '0x0b140a905161555582e13cf20c1fb7685658bfecacf1534a29befbb6dbd00ff6', note: 'Прямой вывод 11.3394 ETH с Bybit на кошелёк (07:29 UTC) → мост Across на Arbitrum → вошли в те самые 50 ETH залога. Запись добавлена 17.08.2026 при сверке capitalIn — раньше этого поступления в истории не было.' },
    { date: '2026-03-20', type: 'borrow', asset: 'USDC', amount: 55680, price: 1, usd: 55680, zone: 'yield', note: 'Заём USDC на Aave для GM пулов' },
    { date: '2026-03-20', type: 'buy', asset: 'GM-BTC/USD', amount: null, price: null, usd: 33732, zone: 'yield', note: 'Депозит в GM BTC/USD пул' },
    { date: '2026-03-20', type: 'buy', asset: 'GM-ETH/USD', amount: null, price: null, usd: 21948, zone: 'yield', txHash: '0x99a6a1e398e24b3ef8d4a8056787625bfe84b7c7a98b60527196c352b73859e2', note: 'Депозит в GM ETH/USD пул' },
    { date: '2026-03-21', type: 'buy', asset: 'PT-reUSDe', external: true, amount: 8285.58, price: 0.9663, usd: 8006.83, zone: 'stability', txHash: '0xdcb8faa363c8ae563ed731d97b1ad80850fffc70f1ca67c7d2ad7a7f84d3325c', note: 'Первый вход PT-reUSDe (Pendle UI: cum 8,285.58 PT, value $8,006.83, implied yield 13.97%)' },
    { date: '2026-03-22', type: 'buy', asset: 'PT-reUSDe', external: true, amount: 7239.92, price: 0.9665, usd: 6997.61, zone: 'stability', txHash: '0x9e01ea1c7f08dce15aefa4ccb1654260cb405c95307bacab34d0a991c72bb54f', note: 'DCA — второй вход PT-reUSDe (Pendle UI: +7,239.92 PT, value $6,997.61, implied yield 14.0%)' },
    { date: '2026-04-14', type: 'buy', asset: 'PT-reUSDe', external: true, amount: 10269.00, price: 0.9752, usd: 10013.80, zone: 'stability', txHash: '0x19aa4b0e80b390d6989696aca3c224a850dd582265d9eda97d89ed42df6ee278', note: 'DCA апрель — третий вход PT-reUSDe (Pendle UI: +10,269.00 PT, value $10,013.80, implied yield 13.67%)' },
    { date: '2026-05-07', type: 'buy', asset: 'PT-reUSDe', external: true, amount: 10317.40, price: 0.9799, usd: 10109.00, zone: 'stability', txHash: '0x753da4d5cc22e1664b9b84eee0a22c1728b5096e84aaba9f6baba88f7997f850', note: 'DCA май — четвёртый вход PT-reUSDe-25JUN2026 (Pendle UI: +10,317.40 PT, value $10,109.00, implied yield 16.48%)' },
    { date: '2026-05-19', type: 'buy', asset: 'BTC', external: true, amount: 0.00802941, price: 76952.21, usd: 617.88, zone: 'growth', txHash: '091bff4b9a93613c4c3003ba18e235b006676342e7b71bd7e98288e1d5a58bc9', note: 'BTC слой 3 → холодный кошелёк' },
    // ===== МИГРАЦИЯ GM ETH/USD → Uniswap v3 CLMM на Base (19 мая 2026) =====
    { date: '2026-05-19', type: 'sell', asset: 'GM-ETH/USD', amount: 13213.80, price: null, usd: 22184, zone: 'yield', chain: 'Arbitrum', note: 'Sell GM ETH/USD в Pair mode на GMX → 5.0517 WETH + 11,409 USDC. P&L +$236 от входа $21,948 (+1.1%, удержание 60д)' },
    { date: '2026-05-19', type: 'bridge', asset: 'WETH', amount: 5.0517, price: null, usd: 10771, zone: 'yield', note: 'Bridge через Mayan Swift v2: Arbitrum → Base. WETH 5.0517 → ETH native 5.04765 на Base (fee ~$9)' },
    { date: '2026-05-19', type: 'bridge', asset: 'USDC', amount: 11408.73, price: null, usd: 11406, zone: 'yield', note: 'Bridge через Mayan Swift v2: Arbitrum → Base. USDC 11,408.73 → 11,404.14 на Base (fee ~$5)' },
    { date: '2026-05-19', type: 'swap', asset: 'USDC→ETH', amount: 1395, price: null, usd: 1395, zone: 'yield', chain: 'Base', note: 'Swap на Base: ~$1,395 USDC → 0.66 ETH (для выравнивания соотношения под CLMM позицию)' },
    { date: '2026-05-19', type: 'deposit', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: null, usd: 21926, zone: 'yield', chain: 'Base', note: 'Create Uniswap v3 CLMM позиция #5150479 на Base: 5.634 WETH + 10,007 USDC, fee tier 0.3%, диапазон $1504-$3203 (выровнен с Recovery enter $1,496)' },
    // ===== CGS-ЦИКЛ (catch-up за −7%/−15%) + врап native BTC — 2026-06-05 =====
    { date: '2026-06-05', type: 'sell', asset: 'GM-BTC/USD', amount: 14981.77, price: null, usd: 31791, zone: 'yield', chain: 'Arbitrum', txHash: '0x87b20f0244d191ed58571016980bfdd2db7e117f3b5d2e444e45aa0b47a46c34', note: 'Продажа GM BTC/USD в Pair mode (CGS-цикл) → 0.2634 BTC + 15,811 USDC. Realized ~-$1,941 vs вход $33,732 (78д удержания, fees включены).' },
    { date: '2026-06-05', type: 'deposit', asset: 'WBTC', amount: 0.2634, price: 60700, usd: 15986, zone: 'growth', chain: 'Arbitrum', txHash: '0x0bceb866fcb2bb231d51dc26860afb0fde98111aa871405814600cbed910c2bd', note: 'BTC из GM-цикла → залог Aave (snapшот BTC ~$60.7K). Снижает цену ликвидации, копит BTC.' },
    { date: '2026-06-05', type: 'buy', asset: 'GM-BTC/USD', amount: 7432.18, price: null, usd: 15791, zone: 'yield', chain: 'Arbitrum', txHash: '0x7123e5f0d9ed9fb11c206ee714b42a3c37bad78bb9d6d38fb2e1925a56341bc8', note: 'Откуп нового GM BTC/USD на USDC из продажи (15,796.75 USDC). Yield-база восстановлена дёшево.' },
    { date: '2026-06-05', type: 'swap', asset: 'BTC→WBTC', amount: 0.0394, price: 60800, usd: 2358, zone: 'growth', chain: 'Bitcoin→Arbitrum', note: 'Врап native BTC (0.0394, слои btc-native-1/2/3) → 0.0388 WBTC на Arbitrum через MetaMask (~1.3% all-in). Native BTC больше нет на bc1q.' },
    { date: '2026-06-05', type: 'deposit', asset: 'WBTC', amount: 0.0388, price: 60800, usd: 2358, zone: 'growth', chain: 'Arbitrum', txHash: '0x4d3a040f19848769d1d826a15ab5ba033a6aab51e63272f0a9808f305bccbfd0', note: 'Врапнутый native BTC → залог Aave. Итого WBTC в Aave: 0.3023.' },
    { date: '2026-06-05', type: 'deposit', asset: 'ETH', external: true, amount: 6.44412, price: 1551.8, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0xf5968bc9951845dc30f8959a79dd60306fb3f47f4dd981fdfb9de5af9b298d14', note: 'Ранний DCA $10K (за 15.06): USDT Bybit → 6.44412 ETH @ $1,551.8 → вывод Arbitrum (0xb4876897, дошло 6.4377) → supply Aave. Усреднение ETH вниз. Следующий DCA 15.07.2026.' },
    // ===== ROLL OVER PT-reUSDe: 25JUN2026 (погашен) → 10DEC2026 — 2026-06-27 =====
    { date: '2026-06-27', type: 'sell', asset: 'PT-reUSDe-25JUN', amount: 36111.93, price: null, usd: 36040.54, zone: 'stability', chain: 'Ethereum', txHash: '0x5f9793c2af049bf7f57c32efd9d151cbe8cf7adddcc6441ec55ba6376dd55d4b', note: 'Redeem погашенного PT-reUSDe-25JUN2026 в Roll over. 36,111.93 PT → $36,040.54. Realized +$913.30 vs cost $35,127.24.' },
    { date: '2026-06-27', type: 'buy', asset: 'PT-reUSDe-10DEC', amount: 38514.4, price: null, usd: 36000.44, zone: 'stability', chain: 'Ethereum', txHash: '0x5f9793c2af049bf7f57c32efd9d151cbe8cf7adddcc6441ec55ba6376dd55d4b', note: 'Roll в PT-reUSDe-10DEC2026 @ implied 15.52% (effective 15.23%, fee $66.50). 38,514.4 PT, погашение 10.12.2026. Stability остаётся на 30%.' },
    // ===== ДОКУПКА PT на простаивавшие стейблы (idle USDT → работа) — 2026-06-27 =====
    { date: '2026-06-16', type: 'deposit', asset: 'USDT', external: true, amount: 10000, price: 1, usd: 10000, zone: 'stability', chain: 'Arbitrum', txHash: '0x45b2c468b8a05c113d03537d12c51038650ae25ef4a9d207b989103cc3198cbd', note: 'Ввод $10,000 USDT0 с биржи на Arbitrum (16:20 UTC). Именно эти деньги 27.06 ушли мостом на Ethereum и были названы «простаивавшими стейблами» — на самом деле это был внешний ввод. Запись добавлена 17.08.2026 при сверке capitalIn.' },
    { date: '2026-06-27', type: 'bridge', asset: 'USDT→USDC', amount: 10000, price: null, usd: 9986.81, zone: 'stability', chain: 'Arbitrum→Ethereum', txHash: '0x5155ea85cabdc6bafecb5b7d849a2ce9507b51a6e693c12c4d29f24c87a1fc03', note: 'Bridge простаивавших стейблов через Across: 10,000 USDT (Arb) → 9,986.81 USDC (Eth), fee ~$1.73. Остаток 625 USDT на Arbitrum.' },
    { date: '2026-06-27', type: 'buy', asset: 'PT-reUSDe-10DEC', amount: 11307.3, price: null, usd: 9983.39, zone: 'stability', chain: 'Ethereum', txHash: '0xfbd82bffc416b115bfe700147edca59a07c2a4907596ceb3d003d6c878441607', note: 'Докупка PT на простаивавшие стейблы: 9,986.81 USDC → 11,307.3 PT @ implied 15.52% (effective 15.23%, fee $19.52). Idle-капитал заработал. Итого PT: 49,821.69. Stability остаётся 30%.' },
    // ===== DCA ИЮЛЬ (за 15.07, внесён 19.07) — 2026-07-19 =====
    { date: '2026-07-19', type: 'deposit', asset: 'USDT', external: true, amount: 10000, price: 1, usd: 10000, zone: 'stability', chain: 'Arbitrum', txHash: '0x783454f85b687fc8341b8207aee4930d28c25212770745fb24ef82593ce27a74', note: 'DCA июль $10K (за 15.07): USDT0 с биржи → кошелёк Arbitrum (15:21 UTC). Итого на кошельке 10,625.40 USDT. Ожидает размещения: план ~$8.7K → PT-reUSDe-10DEC2026, ~$1.9K → WBTC в залог Aave (возврат к точному 70/30).' },
    // ===== СБОР КОМИССИЙ CLMM → реинвест в ETH (прибыль Yield остаётся в рынке) — 2026-07-19 =====
    { date: '2026-07-19', type: 'collect', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: null, usd: 659.81, zone: 'yield', chain: 'Base', txHash: '0x6d0866a9d19659dfe95899ec7618167286823a7f7988ee0c3c16417cb21179a2', note: 'Сбор комиссий CLMM #5150479 за 61.7 дн (APR ~19%): 0.185893 WETH (собрано как ETH) + 312.6558 USDC ≈ $659.81 (17:45 UTC).' },
    { date: '2026-07-19', type: 'swap', asset: 'USDC→ETH', amount: 312.894072, price: 1867.45, usd: 312.89, zone: 'growth', chain: 'Base', txHash: '0x504fc8f7d3aec4afa4aef78603f05de29a008a0d39a3cc37c2cd5dbccfa6301c', note: 'Swap собранных fees 312.894 USDC (вкл. $0.24 старой пыли) → ETH @ ~$1,867 (17:50 UTC). Итого +0.3534 ETH на Base (баланс 0.4275). Stability ≥30% закрыта DCA → прибыль Yield в Growth (позиция eth-clmm-fees-0719).' },
    // ===== РАЗМЕЩЕНИЕ DCA ИЮЛЬ: покупка PT напрямую с Arbitrum (Pendle cross-chain zap) — 2026-07-19 =====
    { date: '2026-07-19', type: 'buy', asset: 'PT-reUSDe-10DEC', amount: 9389.43, price: 0.9266, usd: 8700, zone: 'stability', chain: 'Arbitrum→Ethereum', txHash: '0xd9ade62f97624b6c7c204ba22e548861b616f8106678b5e20cb0d4a4e803fa16', note: 'DCA июль часть 1: 8,700 USDT0 (Arb, tx 0xb5afdc41 18:05 UTC) → Pendle cross-chain zap → 9,389.4339 PT @ $0.9266 all-in (Eth, 18:07 UTC). Implied 18.2%, к погашению 10.12.2026 ≈ +$689. Итого PT: 59,211.13. Остаток 1,925.40 USDT — на WBTC (часть 2).' },
    { date: '2026-07-19', type: 'swap', asset: 'USDT→WBTC', amount: 1925.403846, price: 64386, usd: 1925.40, zone: 'growth', chain: 'Arbitrum', txHash: '0x27c36d38f9929c68a8b9ec34e3a52c20bd19a50235daa1dd0a91d18bea0d5df5', note: 'DCA июль часть 2: swap 1,925.40 USDT → 0.0299041 WBTC @ $64,386 через CoW Swap (fee $0.42, 18:18 UTC).' },
    { date: '2026-07-19', type: 'deposit', asset: 'WBTC', amount: 0.0299041, price: 64386, usd: 1925.40, zone: 'growth', chain: 'Arbitrum', txHash: '0x556403106b6b32a25ca9c2b593b91d5435a28c4fd06e7ec9a892172f0f8fac1c', note: 'WBTC → залог Aave (18:19 UTC). Итого WBTC в Aave: 0.332246. HF 1.90 → 1.92. DCA июль размещён ПОЛНОСТЬЮ: $8.7K PT (Stability ровно 30%) + $1.9K BTC (Growth). Следующий DCA: 15.08.2026.' },
    // ===== DCA АВГУСТ (за 15.08, внесён 14.08) — 2026-08-14 =====
    { date: '2026-08-14', type: 'deposit', asset: 'USDT', external: true, amount: 10000, price: 1, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0x3e9f54283c94253e4d8d9f93b273995d9ff06f9bf24384ed3b5cb1395df23525', note: 'DCA август $10K: 10,000 USDT0 с Bybit → кошелёк Arbitrum (18:39 UTC). Stability ровно 30% + нет признаков закрепления роста → по Уроку 11 весь DCA в Growth, 100% BTC (доля BTC в Growth была 16.2%).' },
    { date: '2026-08-14', type: 'swap', asset: 'USDT→WBTC', amount: 10000.000348, price: 63038, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0x9f19dd91aa5e94f8951c8d19ac8702438d7309b2123657c09d1446647370c1de', note: 'Swap 10,000.000348 USDT0 → 0.1586343 WBTC @ $63,038 через CoW Swap (18:42:53 UTC). Котировка обещала 0.158554 — солвер отдал surplus +0.00008 WBTC (~$5). Комиссии: protocol 0.02% + network $0.03.' },
    { date: '2026-08-14', type: 'deposit', asset: 'WBTC', amount: 0.1586343, price: 63038, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0x2c99508ea21f90a7ba7beb1341892f70fb9d59644935cb0c7042062b1318ed63', note: 'WBTC → залог Aave (18:44:06 UTC). Итого WBTC в Aave: 0.4908933. Залог $138,954, LTV 43.3% → 40.2%, HF 1.92 → 2.06, ликвидация ETH $797 → ~$650. Следующий DCA: 15.09.2026. Открыто: 0.4275 ETH на Base (комиссии CLMM) — бридж в Arbitrum → залог.' },
    // ===== ДОБОР ЗАЙМА ДО LTV 50% (Урок 5, подтверждённый рост) — 2026-09-01 =====
    { date: '2026-09-01', type: 'borrow', asset: 'USDC', amount: 34866, price: 1, usd: 34866, zone: 'yield', chain: 'Arbitrum', txHash: '0x5fcf8b4ab4cd6b2840a5e61685ae1ac826d268f87c6f7bc38153a08d594dc82b', note: 'Добор займа при подтверждённом росте (06:03:10 UTC). ETH $2,482.31, BTC $79,104.69 по Chainlink на блоке 500541844. LTV 30.8% → 49.97%, HF 2.69 → 1.66, долг $55,940 → $90,806, ликвидация ETH $500 → ~$1,231. ТОЧКА ОТСЧЁТА ТРИГГЕРОВ ПЕРЕСЧИТАНА на $2,482.31.' },
    { date: '2026-09-01', type: 'buy', asset: 'GM-ETH/USD', amount: 6646.8978, price: null, usd: 12487, zone: 'yield', chain: 'Arbitrum', txHash: '0x7ddace69edb0680a19aa14af27f5094b22a7fa8f46cfcf4d2924c316eb60e18b', note: 'Переоткрытие GM ETH/USD на заёмные (06:18:35 UTC): 12,487 USDC → 6,646.8978 GM. Single mode, price impact +0.004%, fee 0.05% ($6.24). Выбран ETH-пул: fee APR 5.15% vs 2.53% у BTC при займе 3.48% — BTC-пул давал отрицательный кэрри. GM всего: $30,848 = 40% Yield.' },
    { date: '2026-09-01', type: 'buy', asset: 'PT-reUSDe-10DEC', amount: 23326.17, price: 0.9594, usd: 22379, zone: 'yield', chain: 'Arbitrum→Ethereum', txHash: '0xe9f39504014c96f4edaefb163265b3c506f66ba79a54c4dfc9cb6ee2dc1629b2', txHashDest: '0xb3331bfd410b13261e49856c0a3deec3f368b223b3258960635ace0456cef0a9', note: 'Резерв Yield Zone 30% на ЗАЁМНЫЕ (06:21:52 → 06:23:11 UTC). Cross-chain zap: 22,379 USDC (Arb) → 23,326.17 PT (Eth). Effective Fixed APY 17.79%, implied 18.26% → 18.24%, издержки 0.46% (мост 0.03% + Pendle 0.43%, fee $28.16). ЗОНА YIELD, НЕ Stability — деньги заёмные. PT всего 82,537.3, из них свои 59,211.13.' },
    // ===== СБОР КОМИССИЙ CLMM + idle ETH с Base → залог Aave (прибыль Yield → Growth, без продажи крипты) — 2026-09-13 =====
    { date: '2026-09-13', type: 'collect', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: null, usd: 451.30, zone: 'yield', chain: 'Base', txHash: '0x0cb5f751bfcdc598ab80d49024d77daf11d2e3d0cfa4db7c11f79bf8b25c841b', note: 'Сбор комиссий CLMM #5150479 за 55.4 дн (APR 12.6%): 0.08986 WETH (собрано как ETH) + 224.8105 USDC ≈ $451.30 (03:00:45 UTC, gas $0.005). Позиция не закрыта, в диапазоне.' },
    { date: '2026-09-13', type: 'swap', asset: 'USDC→ETH', amount: 224.810545, price: 2507.3, usd: 224.81, zone: 'growth', chain: 'Base', txHash: '0x22f8446978c700acb070709f98dc030891ae3366bd755ee883e89542bf85883e', note: 'Swap собранных fees 224.81 USDC → 0.0896615 ETH @ $2,507.3 через Uniswap (03:14:27 UTC, gas $0.004). Итого на Base 0.6069 ETH (0.4275 старых + 0.0899 fees + 0.0897 из USDC).' },
    { date: '2026-09-13', type: 'bridge', asset: 'ETH', amount: 0.606487720821842, price: null, usd: 1528.47, zone: 'growth', chain: 'Base→Arbitrum', txHash: '0x7570c0643a43a020a62e3fd46a400a0fbc88eceb82d6dba1d04963d5b0063c79', txHashDest: '0x452f0c424982bd27ee4d8d1d3729ef7689b79a9b1755c4763a093f809f2bad1f', note: 'Across V4: 0.6064877 ETH (Base, 03:16:05 UTC) → 0.605834438 ETH (Arbitrum, та же минута). Стоимость моста 0.000653 ETH ≈ $1.65 (0.11%). На Base осталось 0.00049 ETH на газ.' },
    { date: '2026-09-13', type: 'deposit', asset: 'ETH', amount: 0.68, price: 2520.18, usd: 1713.72, zone: 'growth', chain: 'Arbitrum', txHash: '0x558c4a712773a883c2a75b160752b5dff8a4d708b6fb9b9c8fe288a05c3e270a', note: 'Supply 0.68 ETH → залог Aave через WETH Gateway (03:18:06 UTC, gas $0.009): 0.6058 с моста + 0.0765 старого ETH с Arbitrum. WETH в Aave 57.6751 → 58.3551. Залог $183,436 → $185,005, HF 1.670 → 1.685, LTV 49.6% → 49.1%, ликвидация ETH $1,247 → ~$1,232. На Arbitrum осталось 0.0023 ETH на газ. Не DCA — реинвест прибыли Yield + idle. Следующий шаг: DCA $10K → PT-reUSDe (Stability).' },
    // ===== DCA СЕНТЯБРЬ (за 15.09, внесён 13.09) — 2026-09-13 =====
    { date: '2026-09-13', type: 'deposit', asset: 'USDT', external: true, amount: 10081.66, price: 1, usd: 10081.66, zone: 'stability', chain: 'Arbitrum', txHash: '0x99df6e1628c27d0c26ad3cddc7dd98544013b3fd408d2a0126b7a1f0fd468d3e', note: 'DCA сентябрь: 10,081.66 USDT0 с Bybit → кошелёк Arbitrum (04:03:55 UTC). Сумма подобрана так, чтобы «вложено своих» стало ровно $245,000.00. Stability 25.0% < 30% + рост закреплён (заём добран 01.09) → по Уроку 11 весь DCA в Stability.' },
    { date: '2026-09-13', type: 'buy', asset: 'PT-reUSDe-10DEC', amount: 10464.19326635, price: 0.9635, usd: 10081.66, zone: 'stability', chain: 'Arbitrum→Ethereum', txHash: '0x5535124ead8f36778b7a941656effcdb57374e147eb04cf03b38999f030ab98d', txHashDest: '0xa12497e8438c60bb0d967c96ef51e8499e35cf1218100fe422a5b353aa345be6', note: 'Cross-chain zap Pendle (04:12:33 Arb → 04:13:47 Eth UTC): 10,081.66 USDT0 → 10,464.1933 PT @ $0.9635 all-in. Котировка 10,467.8, получено 10,464.19 (−0.03%). Effective Fixed APY 17.92%, implied 18.21%, fee $8.45, gas $0.02. К погашению 10.12.2026 → $10,464 (+$382.53, +3.79% за 88 дн). PT всего 93,001.49: свои 69,675.32 + заёмные 23,326.17. Stability 25.0% → ~28.2%.' },
    // ===== ТРИГГЕР −7% (ETH $2,308.55 пробит 30.10, исполнено 01.11) — продать 30% GM → BTC в залог → USDC в GM =====
    { date: '2026-11-01', type: 'sell', asset: 'GM-BTC/USD', amount: 3690, price: 2.4943, usd: 9204.05, zone: 'yield', chain: 'Arbitrum', txHash: '0x9189abc1201adc1ab26892d38a46df3b5c0db59a57cff4acae0aa2d0d777e0e1', txHashOrder: '0x89d3db2515cb4d3066950b938342579d54ddd5f924c54a53af894019a829bc58', note: 'Триггер −7% (ETH $2,267 = −8.7% от entry $2,482.31; пробит 30.10, третий день). Продано 3,690 GM BTC/USD = 49.67% пула = 30.4% всей GM-зоны ($30,241), Pair mode (ордер 17:29:06, исполнен 17:29:11 UTC). Получено 0.06106155 WBTC ($4,763.74 @ $78,015) + 4,441.594522 USDC = $9,204.05. Cost basis проданной части $7,843 (15,791 × 49.67%) → realized +$1,361. Взято из BTC-пула, а не пропорционально: он менее доходный и отдаёт WBTC без свапа. Остаток GM BTC 3,739.66.' },
    { date: '2026-11-01', type: 'deposit', asset: 'BTC', amount: 0.06106155, price: 78015, usd: 4763.74, zone: 'growth', chain: 'Arbitrum', txHash: '0x9b8710df6bd0574016bb77a4cbe2a5e6e36aba270fee7783a3247b728c527832', note: 'Supply 0.06106155 WBTC из GM-цикла → залог Aave (17:34:27 UTC). WBTC в Aave 0.4909205 → 0.5519821. Залог $170,731 → $175,560, HF 1.561 → 1.605, LTV 53.5% → 52.0%, ликвидация ETH (BTC на месте) ~$1,216 → ~$1,136. Не DCA — BTC извлечён из Yield по методичке CGS.' },
    { date: '2026-11-01', type: 'buy', asset: 'GM-ETH/USD', amount: 2415.1377321642, price: 1.8391, usd: 4441.59, zone: 'yield', chain: 'Arbitrum', txHash: '0xe458af6e9273e1fb6e912e07d665f023a4789d86eb6bdc9a3b373e97a7516a85', txHashOrder: '0x26b415444e2c9923f75db11cf89f08306e6b710e04901ebbdd78b3bad907f522', note: 'USDC из продажи GM BTC → GM ETH/USD (ордер 17:35:15, исполнен 17:35:19 UTC): 4,441.59 USDC → 2,415.1377 GM. В ETH-пул, а не обратно в BTC: концентрация Yield в более доходном пуле. GM ETH всего 9,062.0355 (cost $16,928.59), GM BTC 3,739.66 (cost $7,948). GM-зона после цикла ≈ $25.6K + $4.76K BTC ушло в Growth. Entry триггеров НЕ меняется: −15% = $2,109.96, −30% = $1,737.62.' },
    // ===== ТЕСТ AERO: сбор комиссий CLMM + снятие 50% ликвидности с Uniswap → Aero WETH/USDC CL50 — 2026-11-05 =====
    { date: '2026-11-05', type: 'collect', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: 2428.04, usd: 426.52, zone: 'yield', chain: 'Base', txHash: '0x84efe313cf7acf9f0099f1c74eb30ab4148c905d3142ae4dfec89844eb018e0d', note: 'Сбор комиссий CLMM #5150479 за 53.0 дн (APR 12.6%): 0.0875956 WETH + 213.8348 USDC ≈ $426.52 @ ETH $2,428.04 (03:30:35 UTC, Base block 53530044). Собрано как WETH, оставлено на Base для депозита в Aero.' },
    { date: '2026-11-05', type: 'withdraw', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: 2428.04, usd: 11683.21, zone: 'yield', chain: 'Base', txHash: '0xdbc80c578b6c4e6aea18c142b82f04039f5ead496baefde6298f5c663a544c7c', note: 'Remove liquidity 50% из CLMM #5150479 (03:31:07 UTC, block 53530060): снято liquidity 692,657,876,147,059 — ровно половина, столько же осталось → 1.82084673 WETH + 7,262.138684 USDC ≈ $11,683.21 @ ETH $2,428.04. Cost basis снятой половины $10,963 → realized +$720.21. Назначение: тест Aero WETH/USDC CL50 в сети Arc (см. записи ниже; первоначальный план «Base 0.12%, без стейка, $1,750-3,250» заменён на Arc 0.04% CL50 со стейком, диапазон $1,498-3,220). На Uniswap остаётся половина, cost $10,963, диапазон прежний. До мостов 1.9084 WETH + 7,475.97 USDC лежали на кошельке Base.' },
    // ===== МОСТЫ Base → Arc и депозит в Aero CL50 (вторая половина CLMM) — 2026-11-05 =====
    { date: '2026-11-05', type: 'bridge', asset: 'WETH', amount: 1.908442321617706, price: 2419.79, usd: 4618.03, zone: 'yield', chain: 'Base→Arc', txHash: '0x8fbfe64926495af54356e208c39313073dc89b81e7ef41c6a97d2d2526f7a14f', txHashDest: '0xf21beee407638c2dd9dbceac2839b6df38086d47146a365096c487bc867372ab', note: 'Relay (через W3A Swap 2.0): 1.908442 WETH Base (10:26:45 UTC, block 53542529) → 1.893631 WETH Arc (10:26:46 UTC, block 29653718). Стоимость моста 0.014811 WETH ≈ $35.84 (0.78%). ETH $2,419.79 по пулу Aero на блоке прихода.' },
    { date: '2026-11-05', type: 'bridge', asset: 'USDC', amount: 7475.973522, price: 1, usd: 7475.97, zone: 'yield', chain: 'Base→Arc', txHash: '0x53bdc4faa0f4f03a288cfa6f8d77b28ba03e2bef1662cfaf042cdc69b5e35cfa', txHashDest: '0x8988a44efcb048673e6f39c14740e9d7104a82b136de2bbc5bc49563de5fb315', note: 'Circle CCTP (через W3A Swap 2.0): 7,475.973522 USDC Base (10:34:51 UTC, block 53542772) → 7,475.923802 USDC Arc (10:56:24 UTC, block 29657226), 21.5 мин. Стоимость 0.0497 USDC. На Arc USDC нативный (gas-токен), 18 знаков в getBalance / 6 знаков в ERC20 0x3600…0000.' },
    { date: '2026-11-05', type: 'deposit', asset: 'Aero-CL-WETH/USDC', amount: null, price: 2419.39, usd: 11886.72, zone: 'yield', chain: 'Arc', txHash: '0x9aeaf14b850e3501d382e5f09a9175ba67bd0da2d6d89b27e698ce2ee7104827', note: 'Aero (Slipstream) WETH/USDC 0.04% CL50, пул 0xAd5eea00…57EacE (11:55:45 UTC, Arc block 29664255, gas 0.022 USDC). Внесено 1.889296168 WETH + 7,315.771065 USDC = $11,886.72 @ ETH $2,419.39 (цена пула, tick −198408). Диапазон $1,498.23-$3,219.56 (ticks −203200/−195550), liquidity 698,045,001,825,800. NFT #18771 сразу застейкан в gauge 0xd74d3b50 (ownerOf = gauge). Сдача 0.004335 WETH вернулась на кошелёк. Из $12,109.73 (половина Uniswap + комиссии): в пул $11,886.72, остаток на кошельке Arc $170.68 (0.004335 WETH + 160.19 USDC), мосты $35.89, движение цены ETH $2,428→$2,419 на 1.908 WETH ≈ $16. Доход позиции = эмиссия AERO (комиссий свопов у застейканной нет); AERO собирать раз в неделю → BTC в залог Aave.' },
    // ===== ТРИГГЕР −15% (GM-цикл №3) — 2026-11-11, ETH $2,061 = −17.0% от entry $2,482.31 =====
    { date: '2026-11-11', type: 'sell', asset: 'GM-BTC/USD', amount: 2617.76, price: 2.4275, usd: 6354.57, zone: 'yield', chain: 'Arbitrum', txHash: '0x284d830ad2aea696494286e0dcc1df072dc04fbb8de43773a06764dc8e90c554', txHashOrder: '0xb0a1454e99ce9ef101c7a46c582fd3c97295d4b242c3fa0ca025b6c32f2b4576', note: 'Триггер −15% ($2,109.96) пробит в ночь на 11.11 (ETH $2,061, −17.0%). По правилу 05.11: 70% от ТЕКУЩЕГО остатка, Single, без 48ч. Продано 2,617.76 GM = 70% от 3,739.66 (ордер 03:39:24, исполнен 03:39:27 UTC), получено 0.08624635 WBTC @ $73,679 = $6,354.57, price impact +0.038%, fee 0. Cost basis проданной части $5,563.60 (7,948 × 70%) → realized +$791. Остаток GM BTC 1,121.90 (cost $2,384.40), ждёт −30%.' },
    { date: '2026-11-11', type: 'sell', asset: 'GM-ETH/USD', amount: 6343.42, price: 1.7580, usd: 11151.55, zone: 'yield', chain: 'Arbitrum', txHash: '0xa4747382f105f1beff29ba80f2eacc70abc7ccee53bd6c51869533697eb6ebcd', txHashOrder: '0xdc777c846fd9607c051c61a1e101bb796acf3efeca6e789cb90990c720a647c6', note: 'Триггер −15%: продано 6,343.42 GM = 70% от 9,062.04 (ордер 03:41:33, исполнен 03:41:37 UTC), получено 5.41129651 WETH @ $2,060.8 = $11,151.55, price impact −0.044%, fee 0. Cost basis проданной части $11,850.01 (16,928.59 × 70%) → realized −$698 (ETH-пул открыт 01.09 по $2,482, просел вместе с ETH). Остаток GM ETH 2,718.6155 (cost $5,078.58), ждёт −30%.' },
    { date: '2026-11-11', type: 'deposit', asset: 'ETH', amount: 5.41129651, price: 2060.8, usd: 11151.55, zone: 'growth', chain: 'Arbitrum', txHash: '0x595003687a4bf8785bccca1f28a38f8c5b802c4ae452a84074927e4612fcb32f', note: 'Supply 5.41129651 WETH из GM-цикла → залог Aave (03:43:34 UTC), режим 81% LTV (не e-mode). WETH в Aave 58.44803 → 63.85933. HF 1.47 → 1.57. ETH не конвертирован в BTC: по решению 05.11 ETH→BTC только на росте.' },
    { date: '2026-11-11', type: 'deposit', asset: 'BTC', amount: 0.08624635, price: 73679, usd: 6354.57, zone: 'growth', chain: 'Arbitrum', txHash: '0x7866ba2d3141395c7df03e4ab1147b3f092740a88bc365e5f0a0a4c6a1849280', note: 'Supply 0.08624635 WBTC из GM-цикла → залог Aave (03:44:05 UTC). WBTC в Aave 0.5519821 → 0.63822845. Залог $161,048 → ≈$178,555, HF 1.57 → 1.63, LTV 56.8% → ≈51.2%, ликвидация ETH ≈ $1,189 → ≈ $1,075. GM-зона после цикла ≈ $7.4K (1,121.90 GM BTC + 2,718.62 GM ETH) до −30% ($1,737.62). Entry триггеров НЕ меняется.' },
    // ===== DCA НОЯБРЬ (DCA #9) — 2026-11-13, на падении: ETH $1,960 (−21%), BTC $69.4K =====
    { date: '2026-11-13', type: 'deposit', asset: 'USDT', external: true, amount: 10000, price: 1, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0x91c3b1b551d3f811e8afe92bf366179b5f2003146d17ece0aedfe4352cfae61f', note: 'DCA ноябрь $10K: 10,000 USDT0 с биржи → кошелёк Arbitrum (12:35:26 UTC, отправитель 0x7da0…058c). Рынок: BTC −6.7% и ETH −6% за сутки, ликвидации $1.4 млрд, ETH −21% от entry $2,482. Stability 34.3% (цель 30-35, дрейф к 65/35 достигнут падением) → по правилу DCA в Growth, 100% BTC. Решение 05.11 «пожарный слой USDC в Aave» отменено: HF-эффект USDC и BTC в залоге почти одинаков (1.47 vs 1.465 при ETH $1,738), задержка действия −30% до погашения PT 10.12 допустима (Иван: −28/−32 без разницы).' },
    { date: '2026-11-13', type: 'swap', asset: 'USDT→WBTC', amount: 10000, price: 69345, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0xf7d95e9e204498e3a5c5822ca924bcdda1a30c25a69d21d2bedcc5017b368106', note: 'Swap 10,000 USDT0 → 0.14420694 WBTC @ $69,345 all-in через CoW Swap (12:37:55 UTC). Котировка 0.144163, солвер отдал surplus +0.000044 WBTC (~$3). Комиссии: protocol 0.02% + network $0.03. Первый клик в CoW был в сети Base (WBTC 0x0555…2B9c), переключили на Arbitrum (WBTC 0x2f2a…5B0f) до свапа.' },
    { date: '2026-11-13', type: 'deposit', asset: 'WBTC', amount: 0.14420694, price: 69345, usd: 10000, zone: 'growth', chain: 'Arbitrum', txHash: '0x15f124b75342b269413990b89e3534f053057be7edfd9bfc12f50c533186544d', note: 'WBTC → залог Aave (12:38:19 UTC). WBTC в Aave 0.63823144 → 0.78243838 (+22.6% BTC в Growth за раз). Залог ≈ $169.6K → ≈ $179.6K, HF 1.55 → ≈ 1.63, LTV 53.9% → ≈ 50.9%, ликвидация ETH ≈ $1,037 → ≈ $870 при BTC на месте (≈ $1,040 при BTC −20%). До −30% ($1,737.62) ликвидной Stability нет (PT до 10.12): на −30% закрываются GM-остаток и оба CLMM, 30% Stability → GM BTC/USDC делается 10.12. Аварийное правило: HF < 1.35 → продать PT на рынке и погасить займ до HF 1.5. Следующий DCA 15.12 (после погашения PT).' },
    // ===== ТРИГГЕР −30% ПО ЧАСАМ ETH (GM-цикл №4) — 2026-11-15, ETH $1,711-1,721 = −30.7% от entry $2,482.31 =====
    { date: '2026-11-15', type: 'sell', asset: 'GM-ETH/USD', amount: 1340, price: 1.6329, usd: 2188.04, zone: 'yield', chain: 'Arbitrum', txHash: '0xf2dfce09c5059fe1ae804434c48fe2189abac5baa3ab79f9df6388ed8390c341', txHashOrder: '0xc4e8c6418e4d61ae303c37830f37ba3d55efc1c138e85b17461c1b5a8e90c108', note: 'Триггер −30% по часам ETH ($1,737.62) пробит в ночь на 15.11 (минимум $1,711.08 в 01:45 UTC). По решениям 3 и 9: остаток GM ETH × фактическая доля ETH в пуле, Single, без 48ч. Продано 1,340 GM = 2,718.62 × 49.3% (ордер 02:14:40, исполнен 02:14:44 UTC, block 524334777), получено 1.230979 WETH (0.609516 + 0.621464) @ $1,777.48 = $2,188.04, price impact −0.050%, fee 0. Cost basis проданной части $2,503.22 → realized −$315. Остаток GM ETH 1,378.6156 (cost $2,575.36), ждёт −50% ($1,241.16). GM BTC не трогали: BTC −20%, его −30% = $55,373. Stability не трогали (идёт по часам BTC).' },
    { date: '2026-11-15', type: 'deposit', asset: 'ETH', amount: 1.230979070263033, price: 1777.48, usd: 2188.04, zone: 'growth', chain: 'Arbitrum', txHash: '0xa110a8c24776d9bc9778f10fca42dc248e996b7457c421b9340ae9930428c307', note: 'Supply 1.230979 WETH из GM-цикла −30% → залог Aave (02:15:54 UTC, block 524335048), 81% LTV (не e-mode). WETH в Aave 63.865 → 65.096. HF 1.48 → 1.50 (на 02:20 UTC 1.52 при ETH $1,797), LTV 54.8%. CLMM не закрывали: по Уроку 4 и Ивану (АМА 16.11.2025) остановка CLMM на −30% от цены открытия каждой позиции: Uniswap #5150479 $1,480.89, Aero #18771 $1,693.57, обе не достигнуты.' },
    { date: '2026-12-03', type: 'sell', asset: 'GM-BTC/USD', amount: 556, price: 2.1052, usd: 1170.47, zone: 'yield', chain: 'Arbitrum', txHash: '0x1e89633f690aaf7a265be36a917eb247443313243b39b6822f280cae881598da', txHashOrder: '0x1fffe87bb5843deb9b7cd4979f6bca8eb666b4efad0608842ff223aed6298dce', note: 'Триггер −30% по часам BTC ($55,373) пробит 03.12 (BTC $53.8-54.4K, −31.4…−32.0% от entry $79,104.69, за сутки −9.4%). По решениям 3 и 9: остаток GM BTC × фактическая доля BTC в пуле, Single, без 48ч. Продано 556 GM = 1,121.90 × 49.6% (ордер 15:47:58, исполнен 15:48:02 UTC, block 529815769), получено 0.02158445 WBTC (0.01076967 + 0.01081478) @ ~$54,228 = $1,170.47, price impact −0.014%, fee 0. Cost basis проданной части $1,181.69 → realized −$11. Остаток GM BTC 565.901 (cost $1,202.71) ждёт −50% по BTC ($39,552). Действие по Stability (30% зоны → GM BTC/USDC) отложено до погашения PT 10.12 (принятый 13.11 риск). Aero не закрывали: решение Алекса 03.12 - держать, закрыть при HF < 1.30 или ETH ≤ $1,543.' },
    { date: '2026-12-03', type: 'deposit', asset: 'BTC', amount: 0.02158445, price: 54228, usd: 1170.47, zone: 'growth', chain: 'Arbitrum', txHash: '0xe7bd4effb4314f0b6fed9af68c11e848341483b028740b6f96596ba4a601e9ec', note: 'Supply 0.02158445 WBTC из GM-цикла −30% по BTC → залог Aave (15:48:59 UTC, block 529815994). WBTC в Aave 0.78244398 → 0.80402843. HF 1.329 → 1.345 (ETH $1,602, BTC $54,388), LTV 62.0%, залог $148,058, долг $91,822.' },
    { date: '2026-12-03', type: 'swap', asset: 'ETH→BTC', amount: 18.2, price: 1617.84, usd: 29444.69, zone: 'growth', chain: 'Arbitrum', txHash: '0x68a15935094ab26a940eebf375e034ff1c26569a07a1feabce1909bca7876e9e', note: '1-й транш перехода ETH → BTC (решение 1, план 16-17.11, исполнен 03.12 в 16:04:36 UTC, block 529819718). Обмен залога в Aave через CoW: 18.2 WETH → 0.53535794 WBTC после всех комиссий (котировка 0.53676, издержки $73.52 = 0.25%). Курс обмена: 1 ETH = 0.029415 BTC (1 BTC = 34.00 ETH). Рынок в момент обмена: ETH $1,617.84, BTC $54,821.07, 1 ETH = 0.029512 BTC; в плановую дату 16.11 было 0.027937 (за те же 18.2 ETH вышло бы 0.508 BTC, сейчас на 0.027 BTC больше). В Aave: WETH 65.1252 → 46.9252, WBTC 0.80402843 → 1.33938637. HF 1.350 → 1.351 (цены подросли; чистый эффект обмена −0.02), порог ликвидации залога 83.4% → 83.0%. ETH-лоты списаны пропорционально по средней $3,468: cost проданного $63,118, получено $29,445 → записанный результат −$33,673. Осталось перевести около 36.5 ETH двумя траншами (следующий около 03.01.2027, пересчёт по живым данным; в ETH остаётся 10% своего капитала).' },
    { date: '2026-12-03', type: 'collect', asset: 'Aero-CL-WETH/USDC', amount: 849.9494, price: 0.3718, usd: 315.65, zone: 'yield', chain: 'Arc→Base', txHash: '0xc2f6a5c7a5e4bd37ec00c39330703445b74e3197e2203254db2b3b41c1aa661b', note: 'Первый сбор наград Aero #18771 за 28 дн (с 05.11): 849.9494 AERO (в сети Arc токен называется xAERO). Позиция осталась застейканной. На Arc ликвидности AERO нет: перевод в Base 1:1 за $0.18, там 849 AERO проданы через Jumper/LI.FI за 0.1952 WETH ($315.65) с доставкой в Arbitrum, затем в 0.00581789 WBTC. Обменник Aero на Base для AERO → USDC/WBTC не сработал (MetaMask не отправлял транзакции, в консоли сайта «abi is required»; баланс, allowance и переводимость токена в порядке); Odos закрыт. Остаток 0.9494 AERO на Base. Урок: награды AERO продавать через Jumper (https://jumper.xyz), сеть Base, проверять, что на выходе WBTC, а не WETH.' },
    { date: '2026-12-03', type: 'collect', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: 1616, usd: 227.66, zone: 'yield', chain: 'Base', txHash: '0x21ac1019736bf0d2e911f7be0708ee557645e35ec6b165aa2e7531e93d3646d5', note: 'Сбор комиссий CLMM #5150479 за 28.5 дн (APR ~32%): 0.07182589 ETH ($116.07) + 111.590483 USDC, 16:32:00 UTC, block 65625724. Позиция продолжает работать. 0.07 ETH → 0.00208343 WBTC в залог; 100.28 USDC переведены в Arbitrum, но пришли как 100.151297 USDC (обмен в WBTC не выполнился), затем 100 USDC обменяны в 0.00187331 WBTC уже в Arbitrum (0x4c2baa97, 17:42:46 UTC) и положены в залог; на Base осталось 11.31 USDC + 0.0023 ETH на газ.' },
    { date: '2026-12-03', type: 'deposit', asset: 'BTC', amount: 0.01067547, price: 54380, usd: 580.53, zone: 'growth', chain: 'Arbitrum', txHash: '0x94a1de15c0d66bcd41d3512d08e1e3adb06e749ff8857160e730af2757c5ddf2', note: 'Supply 0.01067547 WBTC → залог Aave (17:34:49 UTC, block 529840999): 0.00581789 (награды AERO) + 0.00208343 (ETH из комиссий Uniswap) + 0.00277415 (151 USDC сдачи с Arc, заёмные). WBTC в Aave 1.33938637 → 1.35006187. HF после ≈ 1.33 (цены ниже, чем час назад: залог $147.3K, долг $91.8K).' },
    { date: '2026-12-03', type: 'deposit', asset: 'BTC', amount: 0.00187331, price: 53381, usd: 100, zone: 'growth', chain: 'Arbitrum', txHash: '0x85cc15bb81c9b2ed905f823db771f2ca8fb012e5b992a49d60ae8cdca7795e36', note: 'Supply 0.00187331 WBTC → залог Aave (17:43:19 UTC, block 529842983): 100 USDC комиссий Uniswap, обменянные в Arbitrum через Jumper (0x4c2baa97, 17:42:46 UTC). WBTC в Aave 1.35006187 → 1.35193517. HF 1.332.' },
    { date: '2026-12-05', type: 'collect', asset: 'Uniswap-v3-ETH/USDC', amount: null, price: 1366, usd: 23.91, zone: 'yield', chain: 'Base', txHash: null, note: 'Последний сбор комиссий Uniswap #5150479 перед закрытием: 0.008992 ETH + 11.62 USDC за 1.4 дня. ETH ушёл в залог вместе с позицией, 11.62 USDC остались на Base (всего там 22.93 USDC). Хеш добавить.' },
    { date: '2026-12-05', type: 'sell', asset: 'Uniswap-v3-ETH/USDC', amount: 5.621294, price: 1366, usd: 7678.69, zone: 'yield', chain: 'Base', txHash: null, note: 'ЗАКРЫТИЕ Uniswap v3 CLMM #5150479 (около 01:42 UTC). Позиция вышла из диапазона вниз (низ $1,504) и стала 100% ETH: 5.621294 WETH, USDC 0. ETH $1,366 = −34.9% от цены открытия $2,115.55, стоп −30% (Урок 4, решение 11). Cost basis $10,963 → realized −$3,284 (это непостоянные потери: USDC превратились в ETH по пути вниз). Хеш добавить.' },
    { date: '2026-12-05', type: 'sell', asset: 'Aero-CL-WETH/USDC', amount: 5.731837, price: 1366, usd: 7829.69, zone: 'yield', chain: 'Arc', txHash: '0x24aa6623355b5f5df57dcf88e40c94327828d1e0423ae2765eea03636edcafae', note: 'ЗАКРЫТИЕ Aero CL50 #18771 (01:42:52 UTC): анстейк + снятие 100%, 5.731837 WETH, USDC 0. ETH −43.1% от цены открытия $2,419.39; условия решения 12 (ETH <= $1,543 или HF < 1.30) выполнены оба. Cost basis $11,886.72 → realized −$4,057. Итог теста Aero на Arc: вход $36, AERO-награды $316, выход ≈$435 - сеть с тонкой ликвидностью, больше туда не заходим.' },
    { date: '2026-12-05', type: 'bridge', asset: 'ETH', amount: 5.62678, price: 1366, usd: 7686.18, zone: 'yield', chain: 'Base→Arbitrum', txHash: '0x1ab2c24afc54fcb941a5ef3f884ccc8e097680c7bdbe05880406f1add8f7cab7', note: 'Relay: 5.62678 ETH Base (01:44:29 UTC) → Arbitrum. Потери минимальные.' },
    { date: '2026-12-05', type: 'bridge', asset: 'WETH', amount: 5.736172, price: 1366, usd: 7835.61, zone: 'yield', chain: 'Arc→Arbitrum', txHash: '0x1dbb31e8655ecec4d4adaa4e3ffceedd920a3ac0b587c40723ab1bfdb9d994af', note: '5.736172 WETH Arc (01:45:17 UTC) → ETH Arbitrum. Прямого моста нет: маршрут (KyberSwap) разбил сумму на 4 мелких пула Arc, обменял в BTC-токен (≈0.1756 BTC), перевёл и обменял обратно в ETH. Из отправленных с двух сетей 11.36295 ETH дошло ≈11.0409: потеря ≈0.322 ETH ≈ $440 (≈5.6% от суммы Arc), раздельно по мостам не подтверждено. Правило с 05.12: перед мостом сверять «получите», расхождение > 0.5% - стоп.' },
    { date: '2026-12-05', type: 'deposit', asset: 'ETH', amount: 11.0425, price: 1366, usd: 15084.06, zone: 'growth', chain: 'Arbitrum', txHash: '0x34df79b45eaaafb8ffc78c002dc633bd16574959be4bf1af84512868eb91185a', note: 'Supply 11.0425 ETH из двух закрытых CLMM → залог Aave (01:46:10 UTC). WETH в Aave 46.9268 → 57.9693. HF 1.11 → 1.25, LTV 74% → 66%.' },
    { date: '2026-12-05', type: 'sell', asset: 'GM-BTC/USD', amount: 565.901, price: 1.8989, usd: 1074.61, zone: 'yield', chain: 'Arbitrum', txHash: '0x57f11ac98cd49a0eab5479d2385be36d45d52d960847798fc9d8659cbc8c9716', txHashOrder: '0x11b353db48a2c775e173bcc9f072b862196be59532e73b3e2ebcd675cb14259d', note: 'Правило HF < 1.3 (Урок 4: продать GM, актив в залог): весь остаток GM BTC/USD 565.901 GM Single → 0.02481769 WBTC @ ≈$43,300 (01:58:32 UTC). Cost $1,202.71 → realized −$128. Позиция закрыта, на −50% по часам BTC продавать больше нечего.' },
    { date: '2026-12-05', type: 'deposit', asset: 'BTC', amount: 0.02481769, price: 43300, usd: 1074.61, zone: 'growth', chain: 'Arbitrum', txHash: '0x85e162f546380f542699390562b3ae65b4cb6625454f0f9e7c90368bab324c73', note: 'Supply 0.02481769 WBTC из GM BTC → залог Aave (01:59:23 UTC).' },
    { date: '2026-12-05', type: 'sell', asset: 'GM-ETH/USD', amount: 1378.6156, price: 1.4357, usd: 1979.34, zone: 'yield', chain: 'Arbitrum', txHash: '0xb64d82c3ebe3fd92a529a442bf27a52ee591c14d6f8683cb6eca553dae740a29', txHashOrder: '0x6947d2fcf6f4cf283389b345690f1172f89dd64685dbf17a5899319d8b6b4260', note: 'Правило HF < 1.3 (Урок 4): весь остаток GM ETH/USD 1,378.6156 GM Single → 1.45326062 WETH @ ≈$1,362 (01:58:56 UTC). Cost $2,575.36 → realized −$596. Позиция закрыта, на −50% по часам ETH продавать больше нечего.' },
    { date: '2026-12-05', type: 'deposit', asset: 'ETH', amount: 1.45326062, price: 1362, usd: 1979.34, zone: 'growth', chain: 'Arbitrum', txHash: '0xa8df1b3055b3e5d4ec34b007ba15c83c8cf44ef9380a742a79963f21494e74a2', note: 'Supply 1.45326062 WETH из GM ETH → залог Aave (01:59:43 UTC). WETH в Aave 59.4226.' },
    { date: '2026-12-05', type: 'deposit', asset: 'USDC', external: true, amount: 4992.8, price: 1, usd: 5000, zone: 'growth', chain: 'Arbitrum', txHash: '0xc84909bb6f123e1c73af8fe2e78b5e0b45213bd10398133975d88a695499208c', note: 'Досрочный DCA #10 на обвале: 4,992.80 USDC с Bybit → кошелёк Arbitrum (01:55:30 UTC). На Bybit USDT обменян в USDC по 1.0014 (USDT в этот день $0.9987).' },
    { date: '2026-12-05', type: 'swap', asset: 'USDC→WBTC', amount: 4992.83, price: 43094, usd: 4992.83, zone: 'growth', chain: 'Arbitrum', txHash: '0x9fd89181d329859ce60048660954fee09ad5e70b88d7e11a3b197780356c4cf1', note: 'CoW Swap: 4,992.833906 USDC → 0.1158591 WBTC @ $43,094 all-in (02:02:49 UTC). Котировка 0.115646, солвер отдал больше.' },
    { date: '2026-12-05', type: 'deposit', asset: 'WBTC', amount: 0.1158591, price: 43094, usd: 4992.83, zone: 'growth', chain: 'Arbitrum', txHash: '0x1b52a70b41cdcc4ad66fc8750e9f9076386960c0b7f20506dda84c83e6b0fb48', note: 'WBTC → залог Aave (02:03:28 UTC). WBTC в Aave 1.35194 → 1.49261. Итог дня: HF 1.11 → 1.32, LTV 74% → 63%, залог $124K → $146K, долг $91.8K без изменений. PT не продавали (решение Алекса): линия HF < 1.30 → продать заёмные PT и погасить займ.' },
    { date: '2026-12-05', type: 'swap', asset: 'ETH→BTC', amount: 24.45, price: 1377.32, usd: 33675.47, zone: 'growth', chain: 'Arbitrum', txHash: '0x84cc3c3baa6b8b34a35aa5fc0f9e38baa4f4bfac1297e84f0f7e24cd0b3f5404', note: '2-й транш перехода ETH → BTC, досрочно (решение 17: курс на 7.3% лучше транша 1). Обмен залога в Aave: 24.45 WETH → 0.77166744 WBTC (03:08:09 UTC). Курс 1 ETH = 0.031561 BTC; рынок ETH $1377.32 / BTC $43626.53 (0.031571), издержки около $10. WETH в Aave 59.4226 → 34.9727, WBTC 1.49261 → 2.26428. HF 1.345 → около 1.34 на тех же ценах (порог ликвидации WBTC 82% против 84% у WETH). Остался 3-й транш: около 24.4 ETH (в ETH остаётся 10% своего капитала, около 10.5 ETH).' },
    // ===== ВЫХОД ИЗ PENDLE PT-reUSDe-10DEC2026 (погашен 10.12, выход в USDC по рынку через Pendle Redeem → KyberSwap) — 2026-12-11 =====
    { date: '2026-12-11', type: 'sell', asset: 'PT-reUSDe-10DEC', amount: 23326.17, price: 0.98699, usd: 23022.79, zone: 'yield', chain: 'Ethereum', txHash: '0x3310d908250fb860d3871ecb4572c43834f4bb079070ccb413e5a4c996ef3641', note: 'Заёмные (резерв Yield): 23,326.17 PT → 23,022.788707 USDC (06:43:47 UTC, block 26605253, комиссия Pendle $0, газ 0.001138 ETH). Cost $22,379 → realized +$643.79. До номинала не хватило $303 (1.3%): reUSDe на рынке дешевле расчётной цены Re.' },
    { date: '2026-12-11', type: 'swap', asset: 'USDC→WBTC', amount: 23022.788707, price: 46878.28, usd: 23022.79, zone: 'growth', chain: 'Ethereum→Arbitrum', txHash: '0x9cf9aba1a967115438d592f5af924ad5786c80d226efa183bd587d60b0a60684', txHashDest: '0x1999ff4e921b41ddf131bf1a7217f203dc6d7e47b8ed5498449e86df35d15704', note: 'Jumper / LI.FI Intents: 23,022.788707 USDC (Ethereum, 06:48:11 UTC) → 0.49111845 WBTC (Arbitrum, 06:48:44 UTC), all-in $46,878.28. Комиссия LI.FI 4.604557 USDC (0.02%) внутри цены. Решение 13: заёмные из PT → BTC в залог, если HF после ≥ 1.5.' },
    { date: '2026-12-11', type: 'deposit', asset: 'BTC', amount: 0.49111845, price: 46878.28, usd: 23022.79, zone: 'growth', chain: 'Arbitrum', txHash: '0x039a5ebcff2ae08813fc4e6dab2cb458932886023f6a392c7a8ebeae73beb662', note: 'Supply 0.49111845 WBTC → залог Aave (06:49:00 UTC, block 532280062). WBTC в Aave 2.26428 → 2.75540. HF 1.405 → 1.615, LTV 58.8% → 51.1%.' },
    { date: '2026-12-11', type: 'sell', asset: 'PT-reUSDe-10DEC', amount: 69675.32401790514, price: 0.98251, usd: 68457.06, zone: 'stability', chain: 'Ethereum', txHash: '0x95eeca5331ace42c6da401a7f67f6b1337cdc22440fb43b31e2dca39b7107dd5', note: 'Свои (Stability): 69,675.32 PT → 68,457.055512 USDC (06:56:11 UTC, block 26605315, комиссия Pendle $0, газ 0.001177 ETH). Cost $64,765.49 → realized +$3,691.57. До номинала не хватило $1,218 (1.75%). USDC остались на кошельке Ethereum до раскладки Stability. PT на кошельке 0.' },
    // ===== РАСКЛАДКА STABILITY 30/30/40 по таблице триггеров курса — 2026-12-11 =====
    { date: '2026-12-11', type: 'buy', asset: 'PT-reUSDe-20MAY', amount: 21907.520178722538, price: 0.93744, usd: 20537, zone: 'stability', chain: 'Ethereum', txHash: '0x3939a391fbe03fa7ef86c9d14f36f48f54fa586751d5fcf6971cf7aaff6da06b', note: '30% Stability в фикс: 20,537 USDC → 21,907.52 PT-reUSDe-20MAY2027 (07:57:35 UTC, block 26605619). Комиссия Pendle $32.16 внутри цены, газ 0.00169 ETH. Effective fixed APY 12.31% (по курсу Re), от уплаченных долларов около 15.2% годовых за счёт скидки reUSDe 1.4% при покупке.' },
    { date: '2026-12-11', type: 'buy', asset: 'GM-BTC/USD', amount: 10336.290119, price: 1.96702, usd: 20331.75, zone: 'stability', chain: 'Ethereum→Arbitrum→Ethereum', txHash: '0x7e1a99c2662236770dad8179e6ecf3cdf9e36ad79a611262dcad138d0f0826a8', txHashDest: '0xbc09333b71d4e6e5170feacb80f171c29b17f25d411ba9f4542f003cebb0677d', note: '30% Stability → GM BTC/USDC по триггеру BTC −30% (курс). Покупка из Ethereum через GMX: 20,537 USDC отправлено (08:08:23 UTC), GM выпущен в Arbitrum и возвращён в Ethereum токеном 0x91dd54AA…0e21 (08:12:47 UTC): 10,336.290119 GM. 205.246778 USDC осталось на счёте GMX (GMX Account, Arbitrum). Экран обещал 10,459.67 GM. Комиссия пересылки 0.004411 ETH.' },
    { date: '2026-12-11', type: 'bridge', asset: 'USDC→USDG', amount: 27383.055512, price: 1, usd: 27383.06, zone: 'stability', chain: 'Ethereum→Arbitrum', txHash: '0x872d381a60dffe7c6a524d247360051664c5b1b8d71713aeba0f85ce6f69f23c', txHashDest: '0x1ed6b2267386ac3146673e155e45d068026e0d6726b066f47a22d657f6950915', note: '40% Stability, ликвидный резерв под триггер BTC −50%: Jumper / LI.FI Intents, 27,383.055512 USDC (Ethereum, 08:15:23 UTC) → 27,377.120119 USDG (Arbitrum). Потеря 5.94 (0.02%). Назначение: Morpho Gauntlet USDG Premium.' },
    { date: '2026-12-11', type: 'buy', asset: 'GM-BTC/USD', amount: 101.69091349, price: 1.96675, usd: 200, zone: 'stability', chain: 'Arbitrum (счёт GMX)', txHash: '0x366b4d14efcc60d9604be16996c3d5de1520d8d0b8cf0ebb1b957e9f1572395a', note: 'Докупка GM на остаток со счёта GMX: 200 USDC → 101.690913 GM. Эти GM лежат на счёте GMX (GMX Account), не в кошельке. На счёте GMX осталось 5.246778 USDC. Всего GM своих: 10,437.981032, cost $20,531.75.' },
    { date: '2026-12-11', type: 'deposit', asset: 'USDG', amount: 27377.120119, price: 1, usd: 27377.12, zone: 'stability', chain: 'Arbitrum', txHash: '0x7a4f292b187a3250e140f7bf8bc7a0db5cbf998f0102ed86ad1bc2680914d7c4', note: 'Депозит 27,377.120119 USDG в Morpho Gauntlet USDG Premium (получено 13,627.301275 долей хранилища). Ликвидный резерв 40% Stability под триггер BTC −50%.' },
    { date: '2026-12-13', type: 'deposit', asset: 'USDT', external: true, amount: 5000, price: 1, usd: 5000, zone: 'growth', chain: 'Arbitrum', txHash: '0xff8da759298067fbf2c847043b8ff4445150ff15fa43ec8494d3dad9de1a6b70', note: 'DCA #11: 5,000 USDT с Bybit → кошелёк Arbitrum (01:58:46 UTC). На кошелёк дошло ровно 5,000; комиссия Bybit за вывод сверху не подтверждена (если была, добавить во «Вложено своих» и в убытки).' },
    { date: '2026-12-13', type: 'swap', asset: 'USDT→WBTC', amount: 5000, price: 47946.03, usd: 5000, zone: 'growth', chain: 'Arbitrum', txHash: '0x3b8774aa9bb8a953173f70bb20cecb3121d0a5ab4c6e4fdd68caf4c3d0cb6509', note: 'CoW Swap: 5,000.00005 USDT → 0.10428393 WBTC @ $47,946.03 all-in (02:00:48 UTC). Рынок BTC около $47,796: издержки обмена около 0.3% ($15), внутри цены.' },
    { date: '2026-12-13', type: 'deposit', asset: 'WBTC', amount: 0.10428393, price: 47946.03, usd: 5000, zone: 'growth', chain: 'Arbitrum', txHash: '0xcb4759c378c01d56bf0635901645757595214489d9fbe334db114f1d36c20f47', note: 'WBTC → залог Aave (02:02:03 UTC). WBTC в Aave 2.75540 → 2.85969. HF 1.643 → 1.689, LTV 50.2% → 48.9%, залог $188.0K, долг $91.9K без изменений.' },
  ],

  // ======= CGS MODEL PARAMETERS =======
  // По букве курса Web3 Academy (Урок 4, 5, 11):
  //   - Падение считаем от entryETH (точка сборки = момент покупки GM)
  //   - Recovery Mode = просадка >30% от entryETH (т.е. ETH < entryETH × 0.7)
  //   - CLMM работает в Normal; останавливается ТОЛЬКО при просадке >30%
  //   - DCA: падение → Growth (BTC/ETH); закрепление роста (48-72ч) → Stability до 70/30
  cgsModel: {
    name: 'Capital Growth',
    mode: 'Normal', // Normal | Recovery | Emergency — рассчитывается динамически по entryETH
    split: { growth: 70, stability: 30 },
    targetLTV: 50,
    criticalLTV: 60,
    emergencyHF: 1.3,
    // Recovery exit = возврат к точке сборки. Recovery enter = просадка >30%.
    recoveryEnterPrice: 1737.62, // 2482.31 × 0.7 — ниже этого порога считаем Recovery (пересчитано 2026-09-01)
    recoveryExitPrice: 2482,  // возврат к точке отсчёта = выход из Recovery
    dcaAmount: 10000,
    dcaDay: 15,
    // DCA-правило по букве курса (Урок 11):
    dcaRule: 'Падение → DCA в Growth (BTC/ETH дёшево). Закрепление роста (48-72ч, не выходные) → DCA в Stability до возврата 70/30.',
    dcaRuleGrowthSplit: 'распределение BTC/ETH — свободный выбор (можно 100% BTC, 100% ETH или сплит по усмотрению / Crypto Insider). Фиксированного 70/30 BTC/ETH НЕТ — 70/30 относится только к блокам Growth/Stability, не к составу Growth.',
    clmmBlocked: true, // 05.12.2026: обе CLMM закрыты, ETH −45% от entry. Ранее: новые CLMM ETH/USDC не открываем (решение 4); действующие останавливаются по своей точке
    clmmBlockThreshold: 1693.57, // 2026-11-15: стоп CLMM = −30% от цены ETH при ОТКРЫТИИ каждой позиции (Урок 4 + Иван, АМА 16.11.2025). Aero #18771 $1,693.57 (открыт $2,419.39), Uniswap #5150479 $1,480.89 (открыт $2,115.55). Здесь верхний из двух; по позициям — clmmStopPrice. Было 1737.62 (от entryETH) — ошибка решения 9 от 14.11
    yieldZoneSplit: { gm: 40, clmm: 30, stableReserve: 30 }, // базовый сплит Yield в Normal
    // ===== РЕШЕНИЯ 05.11.2026 (разбор Discord W3A + AMA, см. Cryptoinsider/CGS-plan-2026-11.md) =====
    decisions: {
      date: '2026-11-05',
      goalAsset: 'BTC', // решение 14.11.2026: основной актив BTC, ETH → BTC тремя траншами раз в месяц, 10% остаётся в ETH
      targetDrift: { growth: 65, stability: 35 }, // 70/30 остаётся целью, движение к 65/35 только через DCA в Stability, без продаж крипты
      trigger15: 'Объём: 70% остатка GM × доля актива в пуле (около 35% остатка), Single → актив в залог, без ожидания 48ч. Долларовая часть остаётся в GM. 11.11 было продано 70% целиком: отклонение от курса, исправлено в правиле 14.11.',
      trigger30: 'Часы по активу пула. По ETH (−30% = $1,737.62): GM ETH - остаток × доля ETH, Single → в залог; исполнено 15.11 (1,340 GM → 1.231 WETH в залог); Stability НЕ трогаем. CLMM ETH/USDC по этим часам НЕ закрываются: стоп каждой позиции −30% от цены её открытия (Aero $1,694, Uniswap $1,481), новые не открываем. По BTC (−30% = $55,373 от $79,104.69): GM BTC - остаток × доля BTC → в залог; 30% всей своей Stability → GM BTC/USDC.',
      newYieldFlows: 'Существующие GM ETH/USD и CLMM ETH/USDC дорабатывают до триггеров. Все НОВЫЕ потоки Yield → BTC-инструменты: GM BTC/USDC, CLMM BTC/USDC (только во флете выше −30%). Комиссии CLMM → BTC в залог.',
      clmmExit: 'Алерт за 3% до нижней границы. Второй диапазон (−15%/+5% от цены, 0.3%) открывать сразу из ликвидного резерва Yield; первую позицию (уже в ETH) держать 48ч в рабочие дни, затем ETH в залог. До 10.12 резерва нет → старое правило: 48ч, ETH в залог.',
      newLoan: 'Только при трёх условиях одновременно: пропорции Growth/Stability восстановлены, LTV < 40-45%, Fear&Greed < 70. Направление: CLMM BTC/USDC (флет) + GM BTC/USDC.',
      entryReset: 'entryETH обновляется только когда пропорции восстановлены И LTV вернулся к целевому. Новый CLMM и добор займа её не двигают.',
      stabilityLiquidity: 'В фиксе (Pendle PT, лупинг) не больше 1/3 своих стейблов, 2/3 ликвидно. Заёмные стейблы Yield только в ликвидных инструментах.',
      emergencyPT: 'Линия от 05.12 (HF < 1.30 → продать заёмные PT и погасить займ) закрыта 11.12.2026: заёмные PT проданы и ушли в BTC в залог (решение 13). Новая аварийная линия не назначена. Ликвидный резерв своих денег: 40% Stability в USDG (Morpho, Arbitrum).',
      calendar: '11.12 выход из PT-reUSDe-10DEC и раскладка Stability 30/30/40 по таблице курса: 30% (20,537 USDC) → 21,907.52 PT-reUSDe-20MAY2027 (фикс, уровень −70%); 30% → GM BTC/USDC по сработавшему триггеру BTC −30% (10,437.98 GM: 10,336.29 токеном в Ethereum и 101.69 на счёте GMX); 40% → 27,377 USDG в Morpho Gauntlet USDG Premium (Arbitrum), резерв под BTC −50% ($39,552). Заёмные из старого PT → 0.4911 WBTC в залог (HF 1.405 → 1.615). 20.05.2027 погашение PT: перекладка в следующий срок или ждать закрытия скидки, в первые дни в доллары не продавать. DCA $5K в ближайшие дни → BTC в залог.',
    },
  },

  // ======= DCA TRACKING =======
  dcaHistory: [
    { date: '2026-03-21', amount: 8001, target: 'PT-reUSDe', zone: 'stability' },
    { date: '2026-03-22', amount: 7001, target: 'PT-reUSDe', zone: 'stability' },
    { date: '2026-04-14', amount: 10000, target: 'PT-reUSDe', zone: 'stability' },
    { date: '2026-05-07', amount: 10002, target: 'PT-reUSDe', zone: 'stability' },
    { date: '2026-06-05', amount: 10000, target: 'ETH', zone: 'growth' },
    { date: '2026-07-19', amount: 10000, target: 'PT-reUSDe 8.7K + WBTC 1.9K', zone: 'stability' },
    { date: '2026-08-14', amount: 10000, target: 'WBTC 0.1586343', zone: 'growth' },
    { date: '2026-09-13', amount: 10081.66, target: 'PT-reUSDe 10,464.19', zone: 'stability' },
    { date: '2026-11-13', amount: 10000, target: 'WBTC 0.14420694', zone: 'growth' },
    { date: '2026-12-05', amount: 5000, target: 'WBTC 0.1158591 (досрочный, на обвале)', zone: 'growth' },
    { date: '2026-12-13', amount: 5000, target: 'WBTC 0.10428393', zone: 'growth' },
  ],
  totalDCAInvested: 95085.66, // +5,000 DCA #11 13.12.2026 в WBTC. +5,000 (потрачено USDT; дошло 4,992.80 USDC) досрочный DCA #10 05.12.2026 в WBTC. cumulative DCA (35,004 в Stability/Pendle + 10,000 ETH DCA 2026-06-05 + 10,000 USDT DCA 2026-07-19 + 10,000 WBTC DCA 2026-08-14 + 10,081.66 PT DCA 2026-09-13 + 10,000 WBTC DCA 2026-11-13; октябрь пропущен)

  // ======= CAPITAL IN — реальные деньги, заведённые извне =======
  // Реконструкция по on-chain истории (Ethereum + Arbitrum + Unichain), сверено 17.08.2026.
  // ПРАВИЛО (уточнено Алексом 05.12.2026): «Вложено своих» = сколько СВОИХ денег потрачено (списано с биржи), а не сколько дошло.
  //   Разница (комиссия биржи за вывод, обмен на бирже) записывается отдельной строкой в realizedPnL как убыток.
  //   Записи до 05.12.2026 внесены по сумме прихода на кошелёк: комиссии бирж за вывод в них не учтены (биржевых выписок в цепочке нет).
  // Момент учёта: когда деньги приходят на кошелёк СНАРУЖИ (с биржи).
  //   НЕ считаются: мосты между сетями, свопы, заводы в пулы (обе стороны LP — уже пришедшие деньги),
  //   заём на Aave (это долг, не свои), прибыль внутри системы (fees CLMM, Pendle, проценты Aave).
  // Почему НЕ сумма цен лотов: с мая 2025 по март 2026 капитал крутился через пулы на Unichain
  //   десятки раз (купил ETH → продал в пуле → купил снова). Сумма цен лотов ($271,140) считает
  //   каждый круг как новое вложение. Проверка: 20.03.2026 в залог легли 50.9 ETH при цене ETH
  //   $2,137 = $108.8K, а записаны они были на $202.8K.
  // ======= ИСТОРИЯ СТОИМОСТИ ПОРТФЕЛЯ (реконструкция, см. карточку) =======
  valueHistory: {
    start: '2025-05-04',
    calibrateFrom: '2026-03-20',
    // Доказанная разовая ошибка модели. 20.03.2026 модель прибавила $45,792
    // при заведённых $25,169.94 и движении цен +$332 → лишние $20,290.
    // Ончейн-причина: в 10:45 погашено 19,763.24 USDC долга (tx 0x45731fd4…),
    // в 11:24 те же 19,763.07 заняты обратно (tx 0xcabca3f7…) — повторный заём
    // модель в долг не записала. Остаток ~$530 — накопленные проценты по этому долгу.
    // Константа, НЕ производная от live: иначе калибровка плывёт вслед за ценой.
    calibrateMinus: 20290,
    asOf: '2026-09-06',
    note: 'Unichain v4 — по формулам из 64 событий ликвидности; Aave и долг — по фактическим tx; GM и Pendle — приближённо.',
    values: [9764,9798,9787,9771,10236,10288,10642,10572,10548,10699,10663,10609,10598,10520,10550,10588,10585,10612,10693,10586,10590,10614,10624,11183,11194,11184,11089,10570,10604,10799,10761,10800,10155,20855,21187,21089,22016,22967,23080,33531,33009,32546,32712,32678,32329,32487,32447,31105,29674,28796,31171,31625,31259,31226,31316,31471,32221,32059,31086,32929,33115,32307,32397,32928,32660,33317,34296,34804,34808,34795,34818,47843,48755,50135,50629,50915,51080,52253,52309,117778,109892,111816,112228,112588,115199,113809,113704,114033,111617,105931,103076,106190,112138,111759,113576,118246,119783,118308,118241,118055,119065,121965,117942,115369,114921,116187,112140,106083,112731,109903,123305,122453,122482,113753,119116,117019,117125,113344,113689,114152,115249,115560,118764,114811,115067,114180,115034,115039,115135,116150,118974,128608,127735,126452,124624,124086,126145,126087,123275,123569,122668,116225,115310,115009,107653,111827,111462,114728,116645,114807,120136,123670,124365,123739,124401,128075,122738,124671,120660,106466,104263,128573,131018,127820,123940,121385,119615,121237,123854,123760,120784,130954,132480,134791,135349,141313,140201,136095,133848,130940,132218,132984,133955,124877,115069,119358,115952,119725,118651,124255,123780,119158,119068,113314,109510,111288,108958,106892,109872,106697,100402,98113,98256,99332,104345,104540,106733,106364,106882,105514,105583,99227,105742,111940,121966,118065,118638,119404,121650,128288,128494,125548,120281,121318,119533,116048,115954,111313,113154,118648,118597,119462,119724,118120,117496,115924,116793,117557,117625,117144,118451,118358,119541,123821,123893,124526,127343,129787,125350,123194,122544,122484,123776,122816,130802,131816,130566,129808,130280,129347,126099,117243,118778,117728,117746,117643,112703,116838,120356,119804,112905,108729,99323,92651,95470,91241,88025,75966,84780,85583,85668,86191,83078,79975,80157,83922,85316,80777,81920,81594,80185,79895,80618,80741,80102,76143,75911,83757,82572,78765,80066,79044,82427,80664,86276,84104,80368,79952,78619,80796,82479,83045,83854,84555,84678,87896,94765,93325,88753,86107,131899,135460,139932,146264,146414,147351,140596,136161,136274,135618,138185,143020,144941,139961,139800,140556,143537,143329,151615,148591,148806,152208,154479,148633,159606,166275,168576,168022,172526,168316,162937,166338,167231,170375,167954,166889,167206,170300,166277,165213,163026,163452,166114,167448,167748,169486,170546,170149,178298,179265,180502,183450,181581,177621,176401,178281,174476,171770,168808,168651,169175,170388,170669,166238,169551,168641,169480,166872,163669,162594,162836,163427,162496,161867,152020,148538,145964,144375,143382,152635,152544,148545,147253,151685,151208,152597,156145,161093,160621,157326,154041,154316,156653,153966,155709,151079,147344,143105,143994,154401,154088,157206,153722,156909,163732,168040,169791,170363,171614,169481,167182,167719,171572,170844,172107,169512,178278,179866,176020,174592,176361,187803,190199,192473,192563,188480,186952,187966,193658,188881,190913,190222,191109,186621,185458,188476,186852,187755,190594,190148,191107,191317,190918,188064,188534,188322,188766,198327,198407,197882,201377,201798,226041,232973,247950,241459,244397,246363,243678,247928,248970,243335,244511,241693,245393,240749,239013,248880,244623,246327,247146],
  },
  capitalIn: {
    asOf: '2026-12-13',
    deposits: [
      { date: '2025-05-04', chain: 'Ethereum', asset: 'USDT',  amount: 10000,        usd: 10000.00, src: 'Binance', tx: '0xc4d07ba1a61379a29c89916685817eea80354af1db683dcebbefce1136e4fa1a' },
      { date: '2025-05-31', chain: 'Arbitrum', asset: 'USDT0', amount: 10592.679206, usd: 10592.68, src: 'Биржа',   tx: '0xf5878625eef189941c7b11c2f75357fb96ee267b0beb1aa53fc3ce581e491ccb' },
      { date: '2025-06-06', chain: 'Ethereum', asset: 'USDT',  amount: 10699.87,     usd: 10699.87, src: 'Binance', tx: '0xe4317546d681acc64a80b07d8d81242b7e7c093ecaf016c40ba68160033a4ff3' },
      { date: '2025-06-10', chain: 'Ethereum', asset: 'USDT',  amount: 9992.0283,    usd: 9992.03,  src: 'Bybit',   tx: '0x354f99e28c1fbb11e57f4b855f4754616ebcd0c9d4ab79c8c5ac34740f25066b' },
      { date: '2025-07-21', chain: 'Ethereum', asset: 'USDT',  amount: 5000,         usd: 5000.00,  src: 'Binance', tx: '0x5cf9f14c6b679995c52b02b871d49378da8c82c2aaee66cc92fd5bb53c63757a' },
      { date: '2025-07-21', chain: 'Ethereum', asset: 'USDT',  amount: 20000,        usd: 20000.00, src: 'Binance', tx: '0x730ef1b4960fb327030122de033378793bcf565b8db3247a85684c79767e74b2' },
      { date: '2025-07-21', chain: 'Ethereum', asset: 'USDT',  amount: 40000,        usd: 40000.00, src: 'Binance', tx: '0x37c62d693631ffb7a8002353c8f353987fb18b8a74126aa983a2b1e2b0caee9b' },
      { date: '2025-09-12', chain: 'Ethereum', asset: 'USDT',  amount: 3300,         usd: 3300.00,  src: 'Биржа',   tx: '0x0ce0c732647c6b9b0f014680d9836053adcd7de154d4ad5dc7e3bb5f158c6553' },
      { date: '2025-10-11', chain: 'Ethereum', asset: 'USDT',  amount: 10803.3409,   usd: 10803.34, src: 'Биржа',   tx: '0x1341fb274acfa1ae673a10fa2c286f27182626c8e66edd645b35f5d9c8127db3' },
      { date: '2025-10-22', chain: 'Ethereum', asset: 'USDT',  amount: 11936.2985,   usd: 11936.30, src: 'Биржа',   tx: '0x2ede0127cdf1a446adfdbc819f69f715b073c949e0f068550c4c81a3e949bab9' },
      { date: '2025-12-04', chain: 'Ethereum', asset: 'USDT',  amount: 9996.2839,    usd: 9996.28,  src: 'Биржа',   tx: '0x82d802007ed2d25c48255db90c0d9d7fa40cfff668d9362d31fbe69ad2236a99' },
      { date: '2025-12-18', chain: 'Bitcoin',  asset: 'BTC',   amount: 0.02361933,   usd: 2032.80,  src: 'Биржа',   tx: 'd071ca740319d8202adb8c940d17505458f79b0ad9ea61a66cf1c5b22bc31795', note: 'BTC слой 1 @ $86,065' },
      { date: '2025-12-18', chain: 'Arbitrum', asset: 'USDT0', amount: 491.8807,     usd: 491.88,   src: 'Биржа',   tx: '0xf2ab0a9fb4603dfa7f3e2e7c371be89d690af692159dc1c316c6884c1261c677' },
      { date: '2026-03-20', chain: 'Ethereum', asset: 'USDT',  amount: 257.5898,     usd: 257.59,   src: 'Биржа',   tx: '0x91d384ef1970e1316bbc746b011c5268af3f9d31d2fc8bb1697a0e61f6fa9dfe' },
      { date: '2026-03-20', chain: 'Ethereum', asset: 'ETH',   amount: 11.33941672,  usd: 24238.16, src: 'Bybit',   tx: '0x0b140a905161555582e13cf20c1fb7685658bfecacf1534a29befbb6dbd00ff6', note: 'Прямой вывод ETH с Bybit @ $2,137.45 → мост Across → залог Aave' },
      { date: '2026-03-20', chain: 'Arbitrum', asset: 'USDT0', amount: 28.924623,    usd: 28.92,    src: 'Биржа',   tx: '0x0cb2dcf0019913b52e11a92e9ff394684f7ad029140b7a495bc39f2ffbf14b9e' },
      { date: '2026-03-20', chain: 'Arbitrum', asset: 'USDT0', amount: 104.64258,    usd: 104.64,   src: 'Биржа',   tx: '0xfb9621e3b18ba093260c20715a23eff20c7a49c7d7de977622b65972c75d9b21' },
      { date: '2026-03-20', chain: 'Bitcoin',  asset: 'BTC',   amount: 0.00773753,   usd: 540.63,   src: 'Биржа',   tx: '77eaa827a091f8a9c623401bacd3bbd3621f22c15d316fb53b6915ced350aeb7', note: 'BTC слой 2 @ $69,871' },
      { date: '2026-03-21', chain: 'Ethereum', asset: 'USDT',  amount: 7999.2013,    usd: 7999.20,  src: 'Биржа',   tx: '0x94b2b07a88e98bfce103bce9fd39fdeeb83855dd864a24520a7156456e4401cf', note: 'DCA #1' },
      { date: '2026-03-22', chain: 'Ethereum', asset: 'USDT',  amount: 6999.20,      usd: 6999.20,  src: 'Биржа',   tx: '0xe978066ca241c6ef02e2cdf7964490408ed7f3e40b116585e50a4ddaf89845fa', note: 'DCA #2' },
      { date: '2026-04-14', chain: 'Ethereum', asset: 'USDT',  amount: 10036.2269,   usd: 10036.23, src: 'Bybit',   tx: '0xe48f4f136ad6b1ada7a4a13ad85025b23b99215042f9c96908c3646b1033aa69', note: 'DCA #3' },
      { date: '2026-05-07', chain: 'Ethereum', asset: 'USDT',  amount: 10000,        usd: 10000.00, src: 'Биржа',   tx: '0x21ffc28aad11b2f1b3bda4747d17b179bfe3db603fb6c941dbb70beb9433c029', note: 'DCA #4' },
      { date: '2026-05-19', chain: 'Bitcoin',  asset: 'BTC',   amount: 0.00802941,   usd: 617.88,   src: 'Биржа',   tx: '091bff4b9a93613c4c3003ba18e235b006676342e7b71bd7e98288e1d5a58bc9', note: 'BTC слой 3 @ $76,952' },
      { date: '2026-06-05', chain: 'Arbitrum', asset: 'ETH',   amount: 6.43763588,   usd: 10000.00, src: 'Bybit',   tx: '0xb4876897b391c08a7f4f67bb96671f8f23e78ef8557f9a1b34ec76b08bc43df4', note: 'DCA #5 — куплено на бирже за $10,000 @ $1,551.8' },
      { date: '2026-06-16', chain: 'Arbitrum', asset: 'USDT0', amount: 10000,        usd: 10000.00, src: 'Биржа',   tx: '0x45b2c468b8a05c113d03537d12c51038650ae25ef4a9d207b989103cc3198cbd', note: 'Не учитывался до 17.08.2026 — в history попал только как «докупка PT на простаивавшие стейблы» 27.06' },
      { date: '2026-07-19', chain: 'Arbitrum', asset: 'USDT0', amount: 10000,        usd: 10000.00, src: 'Bybit',   tx: '0x783454f85b687fc8341b8207aee4930d28c25212770745fb24ef82593ce27a74', note: 'DCA #6' },
      { date: '2026-08-14', chain: 'Arbitrum', asset: 'USDT0', amount: 10000,        usd: 10000.00, src: 'Bybit',   tx: '0x3e9f54283c94253e4d8d9f93b273995d9ff06f9bf24384ed3b5cb1395df23525', note: 'DCA #7' },
      { date: '2026-09-13', chain: 'Arbitrum', asset: 'USDT0', amount: 10081.66,     usd: 10081.66, src: 'Bybit',   tx: '0x99df6e1628c27d0c26ad3cddc7dd98544013b3fd408d2a0126b7a1f0fd468d3e', note: 'DCA #8 — сумма подобрана до ровных $245,000.00 вложено своих' },
      { date: '2026-11-13', chain: 'Arbitrum', asset: 'USDT0', amount: 10000,        usd: 10000.00, src: 'Биржа',   tx: '0x91c3b1b551d3f811e8afe92bf366179b5f2003146d17ece0aedfe4352cfae61f', note: 'DCA #9 — на падении (ETH −21%), весь в WBTC → залог Aave' },
      { date: '2026-12-05', chain: 'Arbitrum', asset: 'USDC',  amount: 4992.8,       usd: 5000.00,  src: 'Bybit',   tx: '0xc84909bb6f123e1c73af8fe2e78b5e0b45213bd10398133975d88a695499208c', note: 'DCA #10 досрочный - на обвале (BTC −45% от entry), весь в WBTC → залог Aave. Потрачено 5,000 USDT, дошло 4,992.80 USDC: по правилу от 05.12.2026 во «Вложено своих» идёт потраченное, $7.20 комиссий биржи записаны убытком.' },
      { date: '2026-12-13', chain: 'Arbitrum', asset: 'USDT',  amount: 5000,         usd: 5000.00,  src: 'Bybit',   tx: '0xff8da759298067fbf2c847043b8ff4445150ff15fa43ec8494d3dad9de1a6b70', note: 'DCA #11 - весь в WBTC → залог Aave (решение 19). Дошло ровно 5,000 USDT; комиссия Bybit за вывод не подтверждена.' },
    ],
    // Выведено себе (подтверждено Алексом 17.08.2026) — вычитается из вложенного
    withdrawals: [
      { date: '2025-05-31', chain: 'Ethereum', asset: 'USDT', usd: 950.79,  to: '0x589003b5723cdcf1be215bc1fcb9200cf01f0e7b' },
      { date: '2025-07-06', chain: 'Ethereum', asset: 'USDT', usd: 28.50,   to: '0x589003b5723cdcf1be215bc1fcb9200cf01f0e7b' },
      { date: '2025-07-23', chain: 'Ethereum', asset: 'USDT', usd: 4770.00, to: '0x2e5a7d382752eb7f7f63818ff2d16490c086df25' },
      { date: '2025-08-09', chain: 'Ethereum', asset: 'USDT', usd: 2000.00, to: '0x589003b5723cdcf1be215bc1fcb9200cf01f0e7b' },
      { date: '2025-08-09', chain: 'Ethereum', asset: 'USDT', usd: 3000.00, to: '0x589003b5723cdcf1be215bc1fcb9200cf01f0e7b' },
    ],
  },

  // ======= REALIZED P&L (все закрытые/реализованные позиции — расширяемо) =======
  realizedPnL: [
    { date: '2026-05-19', asset: 'GM-ETH/USD', kind: 'income', pnl: 236, note: 'Закрытие GM ETH/USD при миграции в Uniswap CLMM ($22,184 vs вход $21,948)' },
    { date: '2026-06-05', asset: 'GM-BTC/USD', kind: 'asset', pnl: -1941, note: 'Продажа GM BTC/USD в CGS-цикле (получено ~$31,791 vs вход $33,732)' },
    { date: '2026-06-27', asset: 'PT-reUSDe-25JUN', kind: 'income', pnl: 913.30, note: 'Погашение PT-reUSDe-25JUN2026 при Roll over ($36,040.54 vs cost $35,127.24). Капитал ролловернут в PT-reUSDe-10DEC2026.' },
    { date: '2026-07-19', asset: 'CLMM fees (Uniswap #5150479)', kind: 'income', pnl: 659.81, note: 'Собранные комиссии за 61.7 дн (APR ~19.2%). Реинвестированы в ETH на Base @ ~$1,867 (позиция eth-clmm-fees-0719).' },
    { date: '2026-11-01', asset: 'GM-BTC/USD', kind: 'asset', pnl: 1361, note: 'Триггер −7%: продано 3,690 GM (49.67% пула) за $9,204.05 vs cost $7,843 (149 дн удержания, fees включены). 0.06106 WBTC → залог Aave, USDC → GM ETH/USD.' },
    { date: '2026-11-11', asset: 'GM-BTC/USD', kind: 'asset', pnl: 791, note: 'Триггер −15%: продано 2,617.76 GM (70% остатка) за $6,354.57 (0.08624635 WBTC, Single) vs cost $5,563.60. WBTC → залог Aave.' },
    { date: '2026-11-11', asset: 'GM-ETH/USD', kind: 'asset', pnl: -698, note: 'Триггер −15%: продано 6,343.42 GM (70% остатка) за $11,151.55 (5.4113 WETH, Single) vs cost $11,850.01. WETH → залог Aave. Минус = просадка ETH с 01.09 ($2,482 → $2,061), комиссии пула её не перекрыли.' },
    { date: '2026-11-05', asset: 'CLMM fees (Uniswap #5150479)', kind: 'income', pnl: 426.52, note: 'Собранные комиссии за 53.0 дн (APR 12.6%): 0.0876 WETH + 213.83 USDC @ ETH $2,428. Остались на Base → в депозит Aero.' },
    { date: '2026-11-05', asset: 'Uniswap CLMM #5150479 (снято 50%)', kind: 'income', pnl: 720.21, note: 'Снята половина ликвидности: получено $11,683.21 (1.8208 WETH + 7,262.14 USDC @ ETH $2,428.04) vs cost basis половины $10,963. Капитал переезжает в Aero WETH/USDC CL50 (тест, 3 недели).' },
    { date: '2026-11-05', asset: 'Мосты Base→Arc (Relay WETH + CCTP USDC)', kind: 'cost', pnl: -35.89, note: 'Relay: 1.908442 → 1.893631 WETH, издержки 0.014811 WETH ≈ $35.84 (0.78%). CCTP: 7,475.9735 → 7,475.9238 USDC, $0.05. Цена входа в Aero-тест.' },
    { date: '2026-11-15', asset: 'GM-ETH/USD', kind: 'asset', pnl: -315, note: 'Триггер −30% по часам ETH: продано 1,340 GM (остаток × доля ETH 49.3%) за $2,188.04 (1.230979 WETH, Single) vs cost $2,503.22. WETH → залог Aave.' },
    { date: '2026-12-03', asset: 'GM-BTC/USD', kind: 'asset', pnl: -11, note: 'Триггер −30% по часам BTC: продано 556 GM (остаток × доля BTC 49.6%) за $1,170.47 (0.02158445 WBTC, Single) vs cost $1,181.69. WBTC → залог Aave.' },
    { date: '2026-12-03', asset: 'ETH → BTC (транш 1, 18.2 ETH)', kind: 'asset', pnl: -33673, note: 'Обмен залога 18.2 WETH → 0.53535794 WBTC. Проданные ETH-лоты: cost $63,118 (средняя $3,468) против $29,445 по цене обмена $1,617.84. Это запись старой покупки ETH, а не цена обмена: правильность самого обмена смотреть в карточке «Переход ETH → BTC».' },
    { date: '2026-12-03', asset: 'AERO rewards (Aero #18771)', kind: 'income', pnl: 315.65, note: 'Награды Aero за 28 дн: 849 AERO проданы за 0.1952 WETH ($315.65) → 0.00581789 WBTC в залог. Остаток 0.9494 AERO на Base.' },
    { date: '2026-12-03', asset: 'CLMM fees (Uniswap #5150479)', kind: 'income', pnl: 227.66, note: 'Собранные комиссии за 28.5 дн: 0.07182589 ETH + 111.59 USDC @ ETH $1,616. 0.07 ETH и 100 USDC → WBTC в залог.' },
    { date: '2026-12-05', asset: 'Uniswap CLMM #5150479 (закрытие)', kind: 'asset', coin: 'ETH', coinQty: 5.621294, cost: 10963, pnl: -3284.31, note: 'Позиция вышла из диапазона вниз и стала 100% ETH: 5.621294 WETH @ $1,366 = $7,678.69 vs cost basis $10,963. Непостоянные потери: USDC превратились в ETH по пути вниз. ETH → залог Aave.' },
    { date: '2026-12-05', asset: 'CLMM fees (Uniswap #5150479)', kind: 'income', pnl: 23.91, note: 'Последние комиссии за 1.4 дня: 0.008992 ETH + 11.62 USDC.' },
    { date: '2026-12-05', asset: 'Aero CL50 #18771 (закрытие)', kind: 'asset', coin: 'ETH', coinQty: 5.40979, cost: 11886.72, pnl: -4057.03, note: 'Позиция вышла из диапазона вниз и стала 100% ETH: 5.731837 WETH @ $1,366 = $7,829.69 vs cost basis $11,886.72. ETH → залог Aave.' },
    { date: '2026-12-05', asset: 'Мосты Base/Arc → Arbitrum', kind: 'cost', pnl: -439.92, note: 'Отправлено 11.36295 ETH (5.62678 Base + 5.736172 Arc), дошло ≈11.0409: потеря ≈0.322 ETH @ $1,366. Почти всё на маршруте из Arc (4 мелких пула + обмен через BTC-токен).' },
    { date: '2026-12-05', asset: 'GM-BTC/USD', kind: 'asset', coin: 'BTC', coinQty: 0.02481769, cost: 1202.71, pnl: -128.10, note: 'Правило HF < 1.3: продан весь остаток 565.901 GM за ≈$1,074.61 (0.02481769 WBTC, Single) vs cost $1,202.71. WBTC → залог Aave. Позиция закрыта.' },
    { date: '2026-12-05', asset: 'Комиссии Bybit (DCA #10)', kind: 'cost', pnl: -7.20, note: 'Потрачено 5,000 USDT, на кошелёк дошло 4,992.80 USDC: обмен USDT → USDC по 1.0014 (USDT в этот день $0.9987) и комиссия за вывод.' },
    { date: '2026-12-05', asset: 'GM-ETH/USD', kind: 'asset', coin: 'ETH', coinQty: 1.45326062, cost: 2575.36, pnl: -596.02, note: 'Правило HF < 1.3: продан весь остаток 1,378.6156 GM за ≈$1,979.34 (1.45326062 WETH, Single) vs cost $2,575.36. WETH → залог Aave. Позиция закрыта.' },
    { date: '2026-12-05', asset: 'ETH → BTC (транш 2, 24.45 ETH)', kind: 'asset', pnl: -40381, note: 'Обмен залога 24.45 WETH → 0.77166744 WBTC. Проданные ETH-лоты (пропорционально по всем лотам): cost $74,056 (средняя $3,029) против $33,675 по цене обмена $1377.32. Это запись старых покупок ETH, а не цена обмена: правильность самого обмена смотреть в карточке «Переход ETH → BTC».' },
    { date: '2026-12-11', asset: 'PT-reUSDe-10DEC (свои, Stability)', kind: 'income', pnl: 3691.57, note: 'Продано 69,675.32 PT за 68,457.06 USDC vs cost $64,765.49 (средний срок 152 дн, 13.7% годовых вместо обещанных 18.2%; ожидалось +$4,909.83). К номиналу $69,675 не хватило $1,218: PT гасится в reUSDe, а reUSDe продаётся на Uniswap со скидкой к расчётной цене Re.' },
    { date: '2026-12-11', asset: 'PT-reUSDe-10DEC (заёмные, резерв Yield)', kind: 'income', pnl: 643.79, note: 'Продано 23,326.17 PT за 23,022.79 USDC vs cost $22,379 (101 дн, 10.4% годовых вместо 17.8%; ожидалось +$947.17). К номиналу не хватило $303. USDC → 0.49111845 WBTC в залог.' },
    { date: '2026-12-11', asset: 'Газ (выход из Pendle)', kind: 'cost', pnl: -3.96, note: 'Газ Ethereum за три сделки 0.002741 ETH ≈ $3.96. Комиссия LI.FI 4.60 USDC сюда не входит: она уже сидит в цене покупки WBTC $46,878.28. Газ за Approve не посчитан.' },
    { date: '2026-12-11', asset: 'Газ и мост (раскладка Stability)', kind: 'cost', pnl: -15.27, note: 'Мост USDC → USDG: −5.94 (0.02%). Газ и комиссии сети в Ethereum: покупка PT 0.00169 ETH, покупка GM 0.004444 ETH (из них 0.004411 пересылка GMX), мост 0.000368 ETH; всего 0.006502 ETH ≈ $9.33. Комиссии самого GMX (около 0.13%) сидят в стоимости позиции GM.' },
  ],
  // ======= ЛОГ GM-ЦИКЛОВ (слои накопления BTC по методичке) =======
  // ======= ПЕРЕХОД ETH → BTC (решение 1): транши обмена залога. Карточка «Переход ETH → BTC» сравнивает, сколько стоят полученные BTC и сколько стоили бы оставленные ETH =======
  ethToBtc: {
    plannedRatio: 0.027937, plannedDate: '2026-11-16', // курс в плановую дату 1-го транша: ETH $1,808.36 / BTC $64,729.79
    tranches: [
      { n: 1, date: '2026-12-03', time: '16:04:36 UTC', eth: 18.2, btc: 0.53535794, ethPrice: 1617.84, btcPrice: 54821.07, marketRatio: 0.029512, costUsd: 73.52, txHash: '0x68a15935094ab26a940eebf375e034ff1c26569a07a1feabce1909bca7876e9e' },
      { n: 2, date: '2026-12-05', time: '03:08:09 UTC', eth: 24.45, btc: 0.77166744, ethPrice: 1377.32, btcPrice: 43626.53, marketRatio: 0.031571, costUsd: 10.3, txHash: '0x84cc3c3baa6b8b34a35aa5fc0f9e38baa4f4bfac1297e84f0f7e24cd0b3f5404' }, // досрочно по решению 17 (курс на 7.3% лучше транша 1)
    ],
  },
  // ======= ИСПОЛНЕННЫЕ УРОВНИ ПАДЕНИЯ (по часам) — ✅ ставится только по этому списку =======
  triggersExecuted: {
    eth: { '-7': '01.11', '-15': '11.11', '-30': '15.11' }, // −7% 01.11 исполнен продажей GM BTC (по часам ETH, отклонение); −15% 11.11 GM ETH 70% остатка; −30% 15.11 GM ETH 1,340 GM
    btc: { '-7': '01.11', '-15': '11.11', '-30': '03.12' }, // GM BTC −7% и −15% отработаны 01.11 и 11.11 (продавались по часам ETH, повторно не отрабатываем) −30% 03.12 GM BTC 556 GM (по своим часам BTC); Stability 30% → GM BTC/USDC ИСПОЛНЕНО 11.12 (10,336.29 GM на свои); ранее было отложено до 10.12
  },
  gmCycles: [
    { date: '2026-06-05', trigger: 'catch-up −7%/−15%', ethDropPct: -22.7, btcPrice: 60700, btcExtracted: 0.2634, gmRebuy: 15791, realized: -1941 },
    { date: '2026-11-01', trigger: '−7% (30% GM)', ethDropPct: -8.7, btcPrice: 78015, btcExtracted: 0.06106155, gmRebuy: 4441.59, realized: 1361 },
    { date: '2026-11-11', trigger: '−15% (70% остатка GM, Single)', ethDropPct: -17.0, btcPrice: 73679, btcExtracted: 0.08624635, ethExtracted: 5.41129651, ethPrice: 2060.8, gmRebuy: 0, realized: 93 },
    { date: '2026-11-15', trigger: '−30% по часам ETH (GM ETH: остаток × доля ETH, Single)', ethDropPct: -30.7, btcPrice: 64000, btcExtracted: 0, ethExtracted: 1.230979, ethPrice: 1777.48, gmRebuy: 0, realized: -315 },
    { date: '2026-12-03', trigger: '−30% по часам BTC (GM BTC: остаток × доля BTC, Single)', ethDropPct: -35.5, btcPrice: 54228, btcExtracted: 0.02158445, ethExtracted: 0, gmRebuy: 0, realized: -11 },
    { date: '2026-12-05', trigger: 'HF < 1.3 (Урок 4): весь остаток обоих GM, Single', ethDropPct: -45.1, btcPrice: 43300, btcExtracted: 0.02481769, ethExtracted: 1.45326062, ethPrice: 1362, gmRebuy: 0, realized: -724 },
  ],
};

// ======= SAFE FETCH (auto-timeout for file:// CORS issues) =======
const _G = (typeof window !== 'undefined') ? window : globalThis;
const _origFetch = _G.fetch.bind(_G);
_G.fetch = function(url, opts = {}) {
  if (opts.signal) return _origFetch(url, opts); // already has signal
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 10000); // 10s max
  return _origFetch(url, { ...opts, signal: ctrl.signal })
    .finally(() => clearTimeout(timeout));
};

// ======= PROVIDERS (with fallback) =======
let provider, providerETH, providerBase, providerArc;
async function initProviders() {
  // Test RPC
  async function testRpc(url) {
    try {
      const p = new ethers.providers.JsonRpcProvider(url);
      await p.getBlockNumber();
      return p;
    } catch(e) { return null; }
  }
  provider = await testRpc(CONFIG.rpc) || await testRpc(CONFIG.rpcArbitrumFallback);
  if (!provider) provider = new ethers.providers.JsonRpcProvider(CONFIG.rpc); // last resort
  providerETH = await testRpc(CONFIG.rpcEthMainnet) || await testRpc(CONFIG.rpcEthFallback);
  if (!providerETH) providerETH = new ethers.providers.JsonRpcProvider(CONFIG.rpcEthMainnet);
  providerBase = await testRpc(CONFIG.rpcBase) || await testRpc(CONFIG.rpcBaseFallback);
  if (!providerBase) providerBase = new ethers.providers.JsonRpcProvider(CONFIG.rpcBase);
  providerArc = await testRpc(CONFIG.rpcArc) || await testRpc(CONFIG.rpcArcFallback);
  if (!providerArc) providerArc = new ethers.providers.JsonRpcProvider(CONFIG.rpcArc);
  console.log('RPC Arb:', provider.connection.url, '| ETH:', providerETH.connection.url, '| Base:', providerBase.connection.url, '| Arc:', providerArc.connection.url);
}
// Init with defaults, will be replaced after test
provider = new ethers.providers.JsonRpcProvider(CONFIG.rpc);
providerETH = new ethers.providers.JsonRpcProvider(CONFIG.rpcEthMainnet);
providerBase = new ethers.providers.JsonRpcProvider(CONFIG.rpcBase);
providerArc = new ethers.providers.JsonRpcProvider(CONFIG.rpcArc);

// ======= ABI FRAGMENTS =======
const ERC20_ABI = ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)', 'function symbol() view returns (string)'];
const AAVE_POOL_ABI = ['function getUserAccountData(address) view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)'];
const AAVE_DATA_ABI = ['function getUserReserveData(address asset, address user) view returns (uint256 currentATokenBalance, uint256 currentStableDebtBalance, uint256 currentVariableDebtBalance, uint256 principalStableDebtBalance, uint256 scaledVariableDebtBalance, uint256 stableBorrowRate, uint256 liquidityRate, uint40 stableRateLastUpdated, bool usageAsCollateralEnabled)'];
const CHAINLINK_ABI = ['function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)'];
const AAVE_RESERVE_DATA_ABI = ['function getReserveData(address asset) view returns (uint256 unbacked, uint256 accruedToTreasuryScaled, uint256 totalAToken, uint256 totalStableDebt, uint256 totalVariableDebt, uint256 liquidityRate, uint256 variableBorrowRate, uint256 stableBorrowRate, uint256 averageStableBorrowRate, uint256 liquidityIndex, uint256 variableBorrowIndex, uint40 lastUpdateTimestamp)'];
const GMX_READER_ABI = ['function getMarketTokenPrice(address dataStore, tuple(address marketToken, address indexToken, address longToken, address shortToken) market, tuple(uint256 min, uint256 max) indexTokenPrice, tuple(uint256 min, uint256 max) longTokenPrice, tuple(uint256 min, uint256 max) shortTokenPrice, bytes32 pnlFactorType, bool maximize) view returns (int256, tuple(int256 poolValue, int256 longPnl, int256 shortPnl, int256 netPnl, uint256 longTokenAmount, uint256 shortTokenAmount, uint256 longTokenUsd, uint256 shortTokenUsd, uint256 totalBorrowingFees, uint256 borrowingFeePoolFactor, uint256 impactPoolAmount))'];

// ======= STATE =======
let state = { prices: {}, priceChanges: {}, aave: {}, aaveReserves: {}, gm: {}, gmPoolInfo: {}, wallet: {}, walletETHMain: {}, walletBase: {}, walletArc: {}, btcBalance: 0, pendle: { ptBalance: 0, ptPrice: null, ptValue: 0 }, uniswap: {}, aero: {}, lastUpdate: null, error: null };

// ======= HELPERS =======
const fmt = (n, d=2) => n != null ? Number(n).toLocaleString('en-US', {minimumFractionDigits:d, maximumFractionDigits:d}) : '—';
const fmtUSD = (n) => n != null ? '$' + fmt(n) : '—';
const fmtShort = (n) => {
  if (n == null) return '—';
  if (n >= 1e6) return '$' + fmt(n/1e6, 1) + 'M';
  if (n >= 1e3) return '$' + fmt(n/1e3, 1) + 'K';
  return fmtUSD(n);
};

// ======= DATA FETCHERS =======
async function fetchPrices() {
  const clETH = new ethers.Contract(CONFIG.chainlinkETH, CHAINLINK_ABI, provider);
  const clBTC = new ethers.Contract(CONFIG.chainlinkBTC, CHAINLINK_ABI, provider);
  const [ethData, btcData] = await Promise.all([clETH.latestRoundData(), clBTC.latestRoundData()]);
  state.prices.ETH = Number(ethData.answer) / 1e8;
  state.prices.BTC = Number(btcData.answer) / 1e8;

  // Fetch 24h/1h price changes (best-effort, with 5s timeout)
  const priceChangeCtrl = new AbortController();
  const priceChangeTimeout = setTimeout(() => priceChangeCtrl.abort(), 5000);
  try {
    // Try CryptoCompare first (better CORS support for file:// origin)
    const ccResp = await fetch('https://min-api.cryptocompare.com/data/pricemultifull?fsyms=BTC,ETH&tsyms=USD', { signal: priceChangeCtrl.signal });
    if (ccResp.ok) {
      const cc = await ccResp.json();
      const btcRaw = cc.RAW?.BTC?.USD;
      const ethRaw = cc.RAW?.ETH?.USD;
      state.priceChanges = {
        BTC: { h1: btcRaw?.CHANGEPCTHOUR ?? null, h24: btcRaw?.CHANGEPCT24HOUR ?? null },
        ETH: { h1: ethRaw?.CHANGEPCTHOUR ?? null, h24: ethRaw?.CHANGEPCT24HOUR ?? null },
      };
    }
  } catch(e) {
    try {
      const cgResp = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true&include_1h_change=true', { signal: priceChangeCtrl.signal });
      if (cgResp.ok) {
        const cg = await cgResp.json();
        state.priceChanges = {
          BTC: { h1: cg.bitcoin?.usd_1h_change ?? null, h24: cg.bitcoin?.usd_24h_change ?? null },
          ETH: { h1: cg.ethereum?.usd_1h_change ?? null, h24: cg.ethereum?.usd_24h_change ?? null },
        };
      }
    } catch(e2) { /* price changes optional */ }
  } finally { clearTimeout(priceChangeTimeout); }
}

async function fetchAave() {
  const pool = new ethers.Contract(CONFIG.aavePool, AAVE_POOL_ABI, provider);
  const data = await pool.getUserAccountData(CONFIG.wallet);
  state.aave = {
    collateral: Number(data.totalCollateralBase) / 1e8,
    debt: Number(data.totalDebtBase) / 1e8,
    available: Number(data.availableBorrowsBase) / 1e8,
    ltv: Number(data.ltv) / 100,
    liqThreshold: Number(data.currentLiquidationThreshold) / 100,
    hf: Number(data.healthFactor) / 1e18,
  };
}

async function fetchAaveReserves() {
  const dp = new ethers.Contract(CONFIG.aaveDataProvider, AAVE_DATA_ABI, provider);
  const dpRates = new ethers.Contract(CONFIG.aaveDataProvider, AAVE_RESERVE_DATA_ABI, provider);
  const assets = [
    { key: 'WETH', addr: CONFIG.WETH, decimals: 18 },
    { key: 'WBTC', addr: CONFIG.WBTC, decimals: 8 },
    { key: 'USDC', addr: CONFIG.USDC, decimals: 6 },
    { key: 'USDCe', addr: CONFIG.USDCe, decimals: 6 },
    { key: 'USDT', addr: CONFIG.USDT, decimals: 6 },
  ];
  // Fetch user reserve data + reserve-level rate data in parallel
  const [userResults, rateResults] = await Promise.all([
    Promise.all(assets.map(a => dp.getUserReserveData(a.addr, CONFIG.wallet).catch(() => null))),
    Promise.all(assets.map(a => dpRates.getReserveData(a.addr).catch(() => null))),
  ]);
  state.aaveReserves = {};
  assets.forEach((a, i) => {
    if (!userResults[i]) return;
    const r = userResults[i];
    const supplied = Number(r.currentATokenBalance) / Math.pow(10, a.decimals);
    const stableDebt = Number(r.currentStableDebtBalance) / Math.pow(10, a.decimals);
    const varDebt = Number(r.currentVariableDebtBalance) / Math.pow(10, a.decimals);
    if (supplied > 0.0001 || stableDebt > 0.0001 || varDebt > 0.0001) {
      // APY from reserve data (rates are in RAY = 1e27)
      let supplyAPY = null, borrowAPY = null;
      if (rateResults[i]) {
        supplyAPY = Number(rateResults[i].liquidityRate) / 1e25; // /1e27 * 100 for %
        borrowAPY = Number(rateResults[i].variableBorrowRate) / 1e25;
      }
      state.aaveReserves[a.key] = { supplied, stableDebt, varDebt, collateralEnabled: r.usageAsCollateralEnabled, supplyAPY, borrowAPY };
    }
  });
}

async function fetchGMTokens() {
  const gmBTC = new ethers.Contract(CONFIG.gmBTCUSD, ERC20_ABI, provider);
  const gmETH = new ethers.Contract(CONFIG.gmETHUSD, ERC20_ABI, provider);
  const [balBTC, balETH] = await Promise.all([
    gmBTC.balanceOf(CONFIG.wallet),
    gmETH.balanceOf(CONFIG.wallet),
  ]);
  state.gm.btcBal = Number(ethers.utils.formatEther(balBTC));
  state.gm.ethBal = Number(ethers.utils.formatEther(balETH));
  // 11.12.2026: GM BTC/USD куплен из Ethereum, токен лежит там. Прибавляем к балансу пула.
  if (CONFIG.gmBTCUSD_eth) {
    try {
      const gmE = new ethers.Contract(CONFIG.gmBTCUSD_eth, ERC20_ABI, providerETH);
      state.gm.btcBalEth = Number(ethers.utils.formatEther(await gmE.balanceOf(CONFIG.wallet)));
    } catch(e) { console.warn('GM (Ethereum) balance error:', e.message); if (state.gm.btcBalEth == null) throw e; }
    state.gm.btcBal += (state.gm.btcBalEth || 0);
  }
  // GM, лежащие на счёте GMX (GMX Account): докупка со счёта не выводится в кошелёк
  if (CONFIG.gmxAccountGMKey) {
    try {
      const dsG = new ethers.Contract(CONFIG.gmxDataStore, ['function getUint(bytes32) view returns (uint256)'], provider);
      state.gm.btcBalAccount = Number(ethers.utils.formatEther(await dsG.getUint(CONFIG.gmxAccountGMKey)));
    } catch(e) { console.warn('GMX account GM balance error:', e.message); if (state.gm.btcBalAccount == null) throw e; }
    state.gm.btcBal += (state.gm.btcBalAccount || 0);
  }
  // USDC на счёте GMX (GMX Account): остаток после покупки из другой сети
  if (CONFIG.gmxAccountUSDCKey) {
    try {
      const ds = new ethers.Contract(CONFIG.gmxDataStore, ['function getUint(bytes32) view returns (uint256)'], provider);
      state.gm.accountUSDC = Number(await ds.getUint(CONFIG.gmxAccountUSDCKey)) / 1e6;
    } catch(e) { console.warn('GMX account balance error:', e.message); }
  }

  // Get GM token prices via GMX Reader contract (exact match with app.gmx.io)
  // Formula: Reader.getMarketTokenPrice(pnlFactorType=MAX_PNL_FACTOR_FOR_TRADERS, maximize=false)
  // This accounts for trader unrealized PnL (DeFi Llama TVL method overestimated by 2-7%)
  try {
    const READER_ABI = [
      'function getMarketTokenPrice(address dataStore, tuple(address marketToken, address indexToken, address longToken, address shortToken) market, tuple(uint256 min, uint256 max) indexTokenPrice, tuple(uint256 min, uint256 max) longTokenPrice, tuple(uint256 min, uint256 max) shortTokenPrice, bytes32 pnlFactorType, bool maximize) view returns (int256, tuple(int256 poolValue, int256 longPnl, int256 shortPnl, int256 netPnl, uint256 longTokenAmount, uint256 shortTokenAmount, uint256 longTokenUsd, uint256 shortTokenUsd, int256 totalBorrowingFees, uint256 borrowingFeePoolFactor, uint256 impactPoolAmount))',
      'function getNetPnl(address dataStore, tuple(address marketToken, address indexToken, address longToken, address shortToken) market, tuple(uint256 min, uint256 max) indexTokenPrice, bool maximize) view returns (int256)'
    ];
    const SUPPLY_ABI = ['function totalSupply() view returns (uint256)'];
    const reader = new ethers.Contract(CONFIG.gmxReader, READER_ABI, provider);
    const PNL_FACTOR_TRADERS = ethers.utils.keccak256(
      ethers.utils.defaultAbiCoder.encode(['bytes32', 'bytes32'], [
        ethers.utils.keccak256(ethers.utils.toUtf8Bytes('MAX_PNL_FACTOR')),
        ethers.utils.keccak256(ethers.utils.toUtf8Bytes('MAX_PNL_FACTOR_FOR_TRADERS'))
      ])
    );

    // Fetch live oracle prices + DeFi Llama (for APR / fee tracking)
    // 21.09.2026: arbitrum-api.gmxinfra.io лёг целиком (host unreachable, не CORS) → цены GM были н/д.
    // Оба хоста — официальные эндпоинты GMX, у app.gmx.io та же пара с автопереключением. Пробуем по очереди.
    const GMX_PRICE_HOSTS = [
      'https://arbitrum-api.gmxinfra.io/prices/tickers',
      'https://arbitrum-api.gmxinfra2.io/prices/tickers',
    ];
    const fetchGmxTickers = async () => {
      let lastErr = null;
      for (const url of GMX_PRICE_HOSTS) {
        try {
          const r = await fetch(url);
          if (!r.ok) { lastErr = new Error(url + ' → HTTP ' + r.status); continue; }
          const j = await r.json();
          if (Array.isArray(j) && j.length) return j;
          lastErr = new Error(url + ' → пустой ответ');
        } catch (e) { lastErr = e; }
      }
      throw new Error('GMX price API недоступен на всех хостах: ' + (lastErr && lastErr.message));
    };

    const [prices, llamaResp] = await Promise.all([
      fetchGmxTickers(),
      fetch('https://yields.llama.fi/pools'),
    ]);
    const bySym = (s) => prices.find(t => t.tokenSymbol === s);
    const pBTC = bySym('BTC');
    const pWBTC = bySym('WBTC.b') || pBTC;
    const pETH = bySym('ETH');
    const pWETH = bySym('WETH') || pETH;
    const pUSDC = bySym('USDC');
    const ps = (p) => ({ min: p.minPrice, max: p.maxPrice });

    const gmBTCSupplyC = new ethers.Contract(CONFIG.gmBTCUSD, SUPPLY_ABI, provider);
    const gmETHSupplyC = new ethers.Contract(CONFIG.gmETHUSD, SUPPLY_ABI, provider);

    // Parallel calls: pool price (Reader), raw net PnL (uncapped), totalSupply
    // GMX UI formula: realPrice = (poolValue - max(0, netPnl_traders)) / totalSupply
    // When traders are in profit, LP pays them at withdrawal → price drops.
    // Reader.getMarketTokenPrice caps PnL via MAX_PNL_FACTOR to protect LP, but UI shows uncapped.
    const [btcRes, ethRes, btcNetPnl, ethNetPnl, btcSupRaw, ethSupRaw] = await Promise.all([
      reader.getMarketTokenPrice(CONFIG.gmxDataStore, CONFIG.gmBTCMarket, ps(pBTC), ps(pWBTC), ps(pUSDC), PNL_FACTOR_TRADERS, false).catch(() => null),
      reader.getMarketTokenPrice(CONFIG.gmxDataStore, CONFIG.gmETHMarket, ps(pETH), ps(pWETH), ps(pUSDC), PNL_FACTOR_TRADERS, false).catch(() => null),
      reader.getNetPnl(CONFIG.gmxDataStore, CONFIG.gmBTCMarket, ps(pBTC), false).catch(() => ethers.BigNumber.from(0)),
      reader.getNetPnl(CONFIG.gmxDataStore, CONFIG.gmETHMarket, ps(pETH), false).catch(() => ethers.BigNumber.from(0)),
      gmBTCSupplyC.totalSupply(),
      gmETHSupplyC.totalSupply(),
    ]);

    // GMX UI redeemable-стоимость GM = poolValue − положительный PnL трейдеров − impact pool − pending borrowing fees.
    // Reader.poolValue включает impact pool (~6.3 BTC) и pending borrow fees → завышал цену GM на ~1.1% vs app.gmx.io.
    // idxMaxPrice нужен чтобы перевести impactPoolAmount (в index-токенах) в USD: amount(1e dec) × price(1e(30-dec)) / 1e30.
    const adjust = (res, netPnl, supply, idxMaxPrice) => {
      if (!res) return { price: null, tvl: null };
      const u30 = (x) => Number(ethers.utils.formatUnits(x, 30));
      const poolValue = u30(res[1].poolValue);
      const netPnlN = u30(netPnl);
      const positivePnl = netPnlN > 0 ? netPnlN : 0;
      const impactUsd = idxMaxPrice
        ? Number(ethers.utils.formatUnits(ethers.BigNumber.from(res[1].impactPoolAmount).mul(ethers.BigNumber.from(idxMaxPrice)), 30))
        : 0;
      const borrowFees = u30(res[1].totalBorrowingFees);
      const supplyNum = Number(ethers.utils.formatEther(supply));
      if (supplyNum <= 0) return { price: null, tvl: null };
      const tvl = poolValue - positivePnl - impactUsd - borrowFees;
      return { price: tvl / supplyNum, tvl };
    };

    const btcAdj = adjust(btcRes, btcNetPnl, btcSupRaw, pBTC && pBTC.maxPrice);
    const ethAdj = adjust(ethRes, ethNetPnl, ethSupRaw, pETH && pETH.maxPrice);
    if (btcAdj.price != null) { state.gm.btcPrice = btcAdj.price; state.gm.btcPoolTVL = btcAdj.tvl; }
    if (ethAdj.price != null) { state.gm.ethPrice = ethAdj.price; state.gm.ethPoolTVL = ethAdj.tvl; }

    // APR from DeFi Llama (kept as reference — 7d fee APR)
    if (llamaResp.ok) {
      const llamaData = await llamaResp.json();
      const gmxPools = llamaData.data.filter(p => (p.project === 'gmx-v2-perps' || p.project === 'gmx-evm') && p.chain === 'Arbitrum'); // 11.12.2026: DeFi Llama переименовала проект в gmx-evm
      const btcPool = gmxPools.filter(p => p.symbol?.includes('WBTC') && p.symbol?.includes('USDC')).sort((a, b) => b.tvlUsd - a.tvlUsd)[0];
      const ethPool = gmxPools.filter(p => p.symbol === 'ETH-USDC').sort((a, b) => b.tvlUsd - a.tvlUsd)[0];
      if (btcPool) state.gm.btcFeeApr = btcPool.apy != null ? btcPool.apy / 100 : null;
      if (ethPool) state.gm.ethFeeApr = ethPool.apy != null ? ethPool.apy / 100 : null;
    }
  } catch(e) {
    console.warn('GM Reader pricing error:', e.message); srcWarn('gmPricing', e);
    state.gm.btcPrice = null;
    state.gm.ethPrice = null;
  }
}

async function fetchWalletBalances() {
  // === ARBITRUM ===
  const arbTokens = [
    { key: 'ETH', addr: null, decimals: 18, chain: 'Arbitrum' },
    { key: 'WETH', addr: CONFIG.WETH, decimals: 18, chain: 'Arbitrum' },
    { key: 'WBTC', addr: CONFIG.WBTC, decimals: 8, chain: 'Arbitrum' },
    { key: 'USDC', addr: CONFIG.USDC, decimals: 6, chain: 'Arbitrum' },
    { key: 'USDC.e', addr: CONFIG.USDCe, decimals: 6, chain: 'Arbitrum' },
    { key: 'USDT', addr: CONFIG.USDT, decimals: 6, chain: 'Arbitrum' },
    { key: 'USDG', addr: CONFIG.USDG, decimals: 6, chain: 'Arbitrum' },
    { key: 'ARB', addr: CONFIG.ARB, decimals: 18, chain: 'Arbitrum' },
  ];
  state.wallet = {};
  const arbPromises = arbTokens.map(async (t) => {
    try {
      if (!t.addr) {
        const bal = await provider.getBalance(CONFIG.wallet);
        state.wallet[t.key] = { amount: Number(ethers.utils.formatEther(bal)), chain: t.chain };
      } else {
        const c = new ethers.Contract(t.addr, ERC20_ABI, provider);
        const bal = await c.balanceOf(CONFIG.wallet);
        state.wallet[t.key] = { amount: Number(bal) / Math.pow(10, t.decimals), chain: t.chain };
      }
    } catch(e) { state.wallet[t.key] = { amount: 0, chain: t.chain }; }
  });

  // === ETHEREUM MAINNET ===
  const ethMainPromises = [
    (async () => {
      try {
        const bal = await providerETH.getBalance(CONFIG.wallet);
        state.walletETHMain['ETH'] = { amount: Number(ethers.utils.formatEther(bal)), chain: 'Ethereum' };
      } catch(e) { state.walletETHMain['ETH'] = { amount: 0, chain: 'Ethereum' }; }
    })(),
    ...[
      { key: 'USDT', addr: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
      { key: 'USDC', addr: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
      { key: 'WBTC', addr: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', decimals: 8 },
    ].map(async (t) => {
      try {
        const c = new ethers.Contract(t.addr, ERC20_ABI, providerETH);
        const bal = await c.balanceOf(CONFIG.wallet);
        state.walletETHMain[t.key] = { amount: Number(bal) / Math.pow(10, t.decimals), chain: 'Ethereum' };
      } catch(e) { state.walletETHMain[t.key] = { amount: 0, chain: 'Ethereum' }; }
    }),
  ];

  // === BITCOIN ===
  const btcPromise = (async () => {
    try {
      const resp = await fetch('https://mempool.space/api/address/' + CONFIG.btcWallet);
      const data = await resp.json();
      const funded = data.chain_stats?.funded_txo_sum || 0;
      const spent = data.chain_stats?.spent_txo_sum || 0;
      state.btcBalance = (funded - spent) / 1e8;
    } catch(e) { state.btcBalance = 0; }
  })();

  state.walletETHMain = {};

  // === BASE (для CLMM позиции на Uniswap) ===
  state.walletBase = {};
  const basePromises = [
    (async () => {
      try {
        const bal = await providerBase.getBalance(CONFIG.wallet);
        state.walletBase['ETH'] = { amount: Number(ethers.utils.formatEther(bal)), chain: 'Base' };
      } catch(e) { state.walletBase['ETH'] = { amount: 0, chain: 'Base' }; }
    })(),
    ...[
      { key: 'USDC', addr: CONFIG.USDC_BASE, decimals: 6 },
      { key: 'WETH', addr: CONFIG.WETH_BASE, decimals: 18 },
    ].map(async (t) => {
      try {
        const c = new ethers.Contract(t.addr, ERC20_ABI, providerBase);
        const bal = await c.balanceOf(CONFIG.wallet);
        state.walletBase[t.key] = { amount: Number(bal) / Math.pow(10, t.decimals), chain: 'Base' };
      } catch(e) { state.walletBase[t.key] = { amount: 0, chain: 'Base' }; }
    }),
  ];

  // === ARC (остатки после депозита в Aero: заёмные, зона Yield) ===
  // USDC на Arc нативный: читаем через ERC20-обёртку 0x3600…0000 (6 знаков), это та же сумма, что getBalance/1e18.
  state.walletArc = {};
  const arcPromises = [
    { key: 'USDC', addr: CONFIG.USDC_ARC, decimals: 6 },
    { key: 'WETH', addr: CONFIG.WETH_ARC, decimals: 18 },
  ].map(async (t) => {
    try {
      const c = new ethers.Contract(t.addr, ERC20_ABI, providerArc);
      const bal = await c.balanceOf(CONFIG.wallet);
      state.walletArc[t.key] = { amount: Number(bal) / Math.pow(10, t.decimals), chain: 'Arc' };
    } catch(e) { state.walletArc[t.key] = { amount: 0, chain: 'Arc' }; }
  });

  await Promise.all([...arbPromises, ...ethMainPromises, ...basePromises, ...arcPromises, btcPromise]);
}

// ======= UNISWAP V3 CLMM POSITION FETCHER =======
// Подтягивает live данные для NFT позиции #5150479 на Base
async function fetchUniswapV3Position() {
  try {
    const tokenId = CONFIG.uniswapPositionTokenId;
    if (!tokenId) return;

    const NPM_ABI = [
      'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)',
      'function collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) returns (uint256 amount0, uint256 amount1)',
      'function ownerOf(uint256 tokenId) view returns (address)',
    ];
    const FACTORY_ABI = ['function getPool(address tokenA, address tokenB, uint24 fee) view returns (address)'];
    const POOL_ABI = [
      'function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
      'function liquidity() view returns (uint128)',
      'function feeGrowthGlobal0X128() view returns (uint256)',
      'function feeGrowthGlobal1X128() view returns (uint256)',
      'function ticks(int24) view returns (uint128 liquidityGross, int128 liquidityNet, uint256 feeGrowthOutside0X128, uint256 feeGrowthOutside1X128, int56 tickCumulativeOutside, uint160 secondsPerLiquidityOutsideX128, uint32 secondsOutside, bool initialized)',
    ];

    const npm = new ethers.Contract(CONFIG.uniswapNPMBase, NPM_ABI, providerBase);
    const pos = await npm.positions(tokenId);

    const token0 = pos.token0.toLowerCase();
    const token1 = pos.token1.toLowerCase();
    const fee = pos.fee; // 3000 = 0.3%
    const tickLower = pos.tickLower;
    const tickUpper = pos.tickUpper;
    const liquidity = pos.liquidity;
    const tokensOwed0 = pos.tokensOwed0;
    const tokensOwed1 = pos.tokensOwed1;

    // Determine token order (Uniswap orders by address: WETH < USDC numerically)
    const wethIsToken0 = token0 === CONFIG.WETH_BASE.toLowerCase();
    const dec0 = wethIsToken0 ? 18 : 6;
    const dec1 = wethIsToken0 ? 6 : 18;

    // Get pool address from factory
    const factory = new ethers.Contract(CONFIG.uniswapFactoryBase, FACTORY_ABI, providerBase);
    const poolAddr = await factory.getPool(pos.token0, pos.token1, fee);

    const pool = new ethers.Contract(poolAddr, POOL_ABI, providerBase);
    const slot0 = await pool.slot0();
    const sqrtPriceX96 = slot0.sqrtPriceX96;
    const currentTick = slot0.tick;

    // Uniswap V3 amount calculation from liquidity + ticks + current price
    // sqrtRatioA = sqrt(1.0001 ^ tickLower) * 2^96
    // sqrtRatioB = sqrt(1.0001 ^ tickUpper) * 2^96
    // sqrtPrice  = sqrt(currentPrice) * 2^96
    const Q96 = ethers.BigNumber.from(2).pow(96);
    function tickToSqrtPriceX96(tick) {
      // returns BigNumber sqrt(1.0001^tick) * 2^96
      // Use float for precision OK since ticks are bounded
      const price = Math.pow(1.0001, tick);
      const sqrtPrice = Math.sqrt(price);
      // sqrtPrice * 2^96; due to precision use string
      // multiply via BN: scale to 1e18 then convert
      const scaled = Math.floor(sqrtPrice * 1e18);
      // sqrt(price)*2^96 = (scaled/1e18) * 2^96
      return ethers.BigNumber.from(scaled).mul(Q96).div(ethers.BigNumber.from(10).pow(18));
    }

    const sqrtA = tickToSqrtPriceX96(tickLower);
    const sqrtB = tickToSqrtPriceX96(tickUpper);

    let amount0, amount1;
    if (currentTick < tickLower) {
      // Below range: 100% token0
      // amount0 = liquidity * (sqrtB - sqrtA) / (sqrtA * sqrtB / 2^96)
      const num = sqrtB.sub(sqrtA).mul(Q96);
      const den = sqrtB.mul(sqrtA).div(Q96);
      amount0 = liquidity.mul(num).div(den).div(Q96);
      amount1 = ethers.BigNumber.from(0);
    } else if (currentTick >= tickUpper) {
      // Above range: 100% token1
      amount0 = ethers.BigNumber.from(0);
      amount1 = liquidity.mul(sqrtB.sub(sqrtA)).div(Q96);
    } else {
      // In range
      const num0 = sqrtB.sub(sqrtPriceX96).mul(Q96);
      const den0 = sqrtB.mul(sqrtPriceX96).div(Q96);
      amount0 = liquidity.mul(num0).div(den0).div(Q96);
      amount1 = liquidity.mul(sqrtPriceX96.sub(sqrtA)).div(Q96);
    }

    // Convert to human-readable
    const amt0Human = Number(amount0.toString()) / Math.pow(10, dec0);
    const amt1Human = Number(amount1.toString()) / Math.pow(10, dec1);

    // Uncollected fees via staticCall to collect()
    let fees0 = 0, fees1 = 0;
    try {
      const MAX_U128 = ethers.BigNumber.from(2).pow(128).sub(1);
      // staticCall — read-only simulation
      // Note: ownerOf must be wallet for collect to work; we use callStatic with from override
      const result = await npm.callStatic.collect(
        { tokenId, recipient: CONFIG.wallet, amount0Max: MAX_U128, amount1Max: MAX_U128 },
        { from: CONFIG.wallet }
      );
      fees0 = Number(result.amount0.toString()) / Math.pow(10, dec0);
      fees1 = Number(result.amount1.toString()) / Math.pow(10, dec1);
    } catch(e) {
      // Fallback: use tokensOwed from positions() (only includes accrued+collected, not real-time)
      fees0 = Number(tokensOwed0.toString()) / Math.pow(10, dec0);
      fees1 = Number(tokensOwed1.toString()) / Math.pow(10, dec1);
    }

    // Map back to WETH/USDC (in our case WETH is token0)
    const wethAmount = wethIsToken0 ? amt0Human : amt1Human;
    const usdcAmount = wethIsToken0 ? amt1Human : amt0Human;
    const wethFees = wethIsToken0 ? fees0 : fees1;
    const usdcFees = wethIsToken0 ? fees1 : fees0;

    // Current price ETH/USDC from sqrtPriceX96
    // price = (sqrtPriceX96/2^96)^2  (token1 per token0)
    // If WETH is token0 → price is USDC/WETH (what we want)
    // If WETH is token1 → price is WETH/USDC, invert
    const sqrtP = Number(sqrtPriceX96.toString()) / Math.pow(2, 96);
    let priceUSDCperETH = Math.pow(sqrtP, 2);
    if (wethIsToken0) {
      // token1/token0 in 10^(dec1-dec0) scale; here dec1=6, dec0=18, so multiply by 10^12
      priceUSDCperETH = priceUSDCperETH * Math.pow(10, dec0 - dec1);
    } else {
      priceUSDCperETH = (1 / priceUSDCperETH) * Math.pow(10, dec1 - dec0);
    }

    // Determine if in range
    const inRange = currentTick >= tickLower && currentTick < tickUpper;

    state.uniswap = {
      tokenId,
      poolAddress: poolAddr,
      wethAmount,
      usdcAmount,
      wethFees,
      usdcFees,
      currentTick,
      tickLower,
      tickUpper,
      priceUSDCperETH,
      inRange,
      feeBips: fee,
      // computed
      positionValueUSD: wethAmount * (state.prices.ETH || priceUSDCperETH) + usdcAmount,
      feesValueUSD: wethFees * (state.prices.ETH || priceUSDCperETH) + usdcFees,
    };

    // APR расчёт: fees с последнего сбора / position value / days * 365
    // (fees обнуляются при collect — считаем от uniswapClmmFeesSince, а не от даты входа)
    const feesSince = new Date(CONFIG.uniswapClmmFeesSince || CONFIG.uniswapClmmEntryDate);
    const daysActive = Math.max(0.01, (Date.now() - feesSince.getTime()) / 86400000);
    if (state.uniswap.positionValueUSD > 0) {
      state.uniswap.aprFromFees = (state.uniswap.feesValueUSD / state.uniswap.positionValueUSD) * (365 / daysActive) * 100;
      state.uniswap.daysActive = daysActive;
    }
  } catch(e) {
    console.warn('Uniswap V3 position fetch error:', e.message); srcWarn('uniswap', e);
    state.uniswap = { error: e.message };
  }
}

// ======= AERO CL (Slipstream) POSITION FETCHER — Arc =======
// NFT #18771 застейкан в gauge: ownerOf(NFT) = gauge, кошелёк виден только через gauge.stakedValues(wallet).
// Математика ликвидности та же, что у Uniswap v3 (Slipstream = форк v3 с tickSpacing вместо fee).
// Доход застейканной позиции = эмиссия AERO: gauge.earned(wallet, [tokenId]). Комиссий свопов у неё нет.
let AERO_PX = { usd: null, ts: 0 };
async function fetchAeroPrice() {
  if (AERO_PX.usd && Date.now() - AERO_PX.ts < 10 * 60 * 1000) return AERO_PX.usd;
  try {
    const r = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=' + CONFIG.aeroCoingeckoId + '&vs_currencies=usd');
    if (r.ok) { const d = await r.json(); const px = d[CONFIG.aeroCoingeckoId]?.usd; if (px) AERO_PX = { usd: px, ts: Date.now() }; }
  } catch(e) { console.warn('AERO price:', e.message); }
  return AERO_PX.usd;
}
async function fetchAeroPosition() {
  try {
    const tokenId = CONFIG.aeroPositionTokenId;
    if (!tokenId) return;
    const NPM_ABI = ['function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, int24 tickSpacing, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)', 'function ownerOf(uint256 tokenId) view returns (address)'];
    const POOL_ABI = ['function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, bool unlocked)'];
    const GAUGE_ABI = ['function stakedContains(address depositor, uint256 tokenId) view returns (bool)', 'function stakedValues(address depositor) view returns (uint256[])', 'function earned(address account, uint256[] tokenIds) view returns (uint256)'];

    const npm = new ethers.Contract(CONFIG.aeroNPMArc, NPM_ABI, providerArc);
    const pool = new ethers.Contract(CONFIG.aeroPoolArc, POOL_ABI, providerArc);
    const gauge = new ethers.Contract(CONFIG.aeroGaugeArc, GAUGE_ABI, providerArc);
    const [pos, slot0, staked, owner] = await Promise.all([
      npm.positions(tokenId), pool.slot0(),
      gauge.stakedContains(CONFIG.wallet, tokenId).catch(() => null),
      npm.ownerOf(tokenId).catch(() => null),
    ]);
    const token0 = pos.token0.toLowerCase();
    const wethIsToken0 = token0 === CONFIG.WETH_ARC.toLowerCase();
    const dec0 = wethIsToken0 ? 18 : 6, dec1 = wethIsToken0 ? 6 : 18;
    const tickLower = pos.tickLower, tickUpper = pos.tickUpper, liquidity = pos.liquidity;
    const sqrtPriceX96 = slot0.sqrtPriceX96, currentTick = slot0.tick;

    const Q96 = ethers.BigNumber.from(2).pow(96);
    const tickToSqrtPriceX96 = (tick) => ethers.BigNumber.from(Math.floor(Math.sqrt(Math.pow(1.0001, tick)) * 1e18)).mul(Q96).div(ethers.BigNumber.from(10).pow(18));
    const sqrtA = tickToSqrtPriceX96(tickLower), sqrtB = tickToSqrtPriceX96(tickUpper);
    let amount0, amount1;
    if (currentTick < tickLower) {
      amount0 = liquidity.mul(sqrtB.sub(sqrtA).mul(Q96)).div(sqrtB.mul(sqrtA).div(Q96)).div(Q96);
      amount1 = ethers.BigNumber.from(0);
    } else if (currentTick >= tickUpper) {
      amount0 = ethers.BigNumber.from(0);
      amount1 = liquidity.mul(sqrtB.sub(sqrtA)).div(Q96);
    } else {
      amount0 = liquidity.mul(sqrtB.sub(sqrtPriceX96).mul(Q96)).div(sqrtB.mul(sqrtPriceX96).div(Q96)).div(Q96);
      amount1 = liquidity.mul(sqrtPriceX96.sub(sqrtA)).div(Q96);
    }
    const amt0 = Number(amount0.toString()) / Math.pow(10, dec0);
    const amt1 = Number(amount1.toString()) / Math.pow(10, dec1);
    const wethAmount = wethIsToken0 ? amt0 : amt1;
    const usdcAmount = wethIsToken0 ? amt1 : amt0;
    const sqrtP = Number(sqrtPriceX96.toString()) / Math.pow(2, 96);
    let priceUSDCperETH = Math.pow(sqrtP, 2);
    priceUSDCperETH = wethIsToken0 ? priceUSDCperETH * Math.pow(10, dec0 - dec1) : (1 / priceUSDCperETH) * Math.pow(10, dec1 - dec0);
    const tickPrice = (t) => Math.pow(1.0001, t) * Math.pow(10, wethIsToken0 ? dec0 - dec1 : dec1 - dec0);

    // Эмиссия AERO (накоплено, не собрано) + цена AERO
    let aeroEarned = 0;
    try { const e = await gauge.earned(CONFIG.wallet, [tokenId]); aeroEarned = Number(e.toString()) / 1e18; } catch(e) { console.warn('Aero earned:', e.message); }
    const aeroPrice = await fetchAeroPrice();

    const ethPx = state.prices.ETH || priceUSDCperETH;
    const positionValueUSD = wethAmount * ethPx + usdcAmount;
    const rewardsValueUSD = aeroPrice ? aeroEarned * aeroPrice : 0;
    const since = new Date(CONFIG.aeroClmmFeesSince || CONFIG.aeroClmmEntryDate);
    const daysActive = Math.max(0.01, (Date.now() - since.getTime()) / 86400000);
    state.aero = {
      tokenId, poolAddress: CONFIG.aeroPoolArc, gauge: CONFIG.aeroGaugeArc,
      wethAmount, usdcAmount, currentTick, tickLower, tickUpper,
      rangeLow: tickPrice(tickLower), rangeHigh: tickPrice(tickUpper),
      priceUSDCperETH, inRange: currentTick >= tickLower && currentTick < tickUpper,
      staked: staked === null ? (owner && owner.toLowerCase() === CONFIG.aeroGaugeArc.toLowerCase()) : !!staked,
      liquidity: liquidity.toString(),
      aeroEarned, aeroPrice, rewardsValueUSD, positionValueUSD, daysActive,
      aprFromRewards: positionValueUSD > 0 ? (rewardsValueUSD / positionValueUSD) * (365 / daysActive) * 100 : null,
    };
  } catch(e) {
    console.warn('Aero CL position fetch error:', e.message); srcWarn('aero', e);
    state.aero = { error: e.message };
  }
}

async function fetchMorpho() {
  const m = CONFIG.morpho; if (!m || !m.vault) return;
  state.morpho = state.morpho || {};
  const v = new ethers.Contract(m.vault, ['function balanceOf(address) view returns (uint256)', 'function convertToAssets(uint256) view returns (uint256)'], provider);
  const sh = await v.balanceOf(CONFIG.wallet);
  const as = sh.gt(0) ? await v.convertToAssets(sh) : ethers.BigNumber.from(0);
  state.morpho.shares = Number(ethers.utils.formatUnits(sh, 18));
  state.morpho.assets = Number(ethers.utils.formatUnits(as, 6));
  try {
    const r = await fetch('https://api.morpho.org/graphql', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'query{ vaultV2s(first:100, where:{chainId_in:[42161]}){ items{ address netApy totalAssetsUsd liquidityUsd } } }' }) });
    if (r.ok) {
      const j = await r.json();
      const it = ((((j || {}).data || {}).vaultV2s || {}).items || []).find(x => (x.address || '').toLowerCase() === m.vault.toLowerCase());
      if (it) { state.morpho.netApy = it.netApy; state.morpho.tvl = it.totalAssetsUsd; state.morpho.liquidity = it.liquidityUsd; }
    }
  } catch(e) { console.warn('Morpho API error:', e.message); }
}

async function fetchPendlePT() {
  // Fetch PT-reUSDe balance on Ethereum mainnet
  try {
    const ptContract = new ethers.Contract(CONFIG.pendlePT_reUSDe, ERC20_ABI, providerETH);
    const bal = await ptContract.balanceOf(CONFIG.wallet);
    state.pendle.ptBalance = Number(ethers.utils.formatUnits(bal, CONFIG.pendlePT_reUSDe_decimals));
  } catch(e) {
    console.warn('PT balance fetch error:', e.message); srcWarn('pendleBalance', e);
    state.pendle.ptBalance = 0;
  }

  // Fetch PT price from Pendle API
  try {
    const resp = await fetch('https://api-v2.pendle.finance/core/v1/1/markets/' + CONFIG.pendleMarketId);
    if (resp.ok) {
      const data = await resp.json();
      state.pendle.ptPrice = data.pt?.price?.usd ?? null;
      // Also grab implied APY
      state.pendle.impliedApy = data.impliedApy ?? null;
    }
  } catch(e) {
    console.warn('Pendle API error:', e.message); srcWarn('pendlePrice', e);
  }

  // Calculate value
  if (state.pendle.ptBalance > 0 && state.pendle.ptPrice) {
    state.pendle.ptValue = state.pendle.ptBalance * state.pendle.ptPrice;
  } else if (state.pendle.ptBalance > 0) {
    // Fallback: PT ≈ $1 at maturity, currently ~$0.965
    state.pendle.ptValue = state.pendle.ptBalance * 0.965;
  } else {
    state.pendle.ptValue = 0;
  }
}


const CGS_START = '2026-03-20';

// ======= РАСЧЁТ ЗОН (Growth / Yield / Stability, собственный капитал) =======
// Чистая функция над state: её зовёт и страница (renderZones), и сервер (snapshot).
function computeZones() {
  const a = state.aave;
  const g = state.gm;
  const w = state.wallet;
  const p = state.prices;

  // Growth: Aave collateral + ALL BTC + ALL ETH across ALL chains (wallet, not in Aave)
  const btcNativeUSD = (state.btcBalance || 0) * (p.BTC || 0);
  // Wallet ETH/WBTC on Arbitrum (not deposited on Aave — Aave collateral already counted separately)
  const arbETHWallet = (w['ETH']?.amount || 0) * (p.ETH || 0);
  const arbWETHWallet = (w['WETH']?.amount || 0) * (p.ETH || 0);
  const arbWBTCWallet = (w['WBTC']?.amount || 0) * (p.BTC || 0);
  // Wallet ETH/WBTC on Ethereum mainnet
  const ethMainETHWallet = (state.walletETHMain['ETH']?.amount || 0) * (p.ETH || 0);
  const ethMainWBTCWallet = (state.walletETHMain['WBTC']?.amount || 0) * (p.BTC || 0);
  // Wallet ETH on Base (Growth = ВСЯ крипта на ВСЕХ сетях; добавлено 2026-07-19 — CLMM fees реинвестированы в ETH на Base)
  const baseETHWallet = ((state.walletBase || {})['ETH']?.amount || 0) * (p.ETH || 0);
  // Стейблы, лежащие в Aave как supply (пожарный слой Stability, DCA 11.2026): они входят в a.collateral,
  // если включены как залог, поэтому из Growth их вычитаем и считаем в Stability.
  const resv = state.aaveReserves || {};
  const aaveStables = ((resv.USDC && resv.USDC.supplied) || 0) + ((resv.USDCe && resv.USDCe.supplied) || 0) + ((resv.USDT && resv.USDT.supplied) || 0);
  const aaveStablesInCollateral = (['USDC', 'USDCe', 'USDT']).reduce((acc, k) => acc + ((resv[k] && resv[k].collateralEnabled && resv[k].supplied) || 0), 0);
  const growthValue = (a.collateral || 0) - aaveStablesInCollateral + btcNativeUSD + arbETHWallet + arbWETHWallet + arbWBTCWallet + ethMainETHWallet + ethMainWBTCWallet + baseETHWallet;

  // Yield: GM pools + Uniswap v3 CLMM на Base (всё на заёмные стейблы)
  const gmBtcValAll = g.btcPrice && g.btcBal ? g.btcBal * g.btcPrice : 0;
  // 11.12.2026: часть GM BTC куплена на СВОИ (Stability, триггер BTC −30%) — см. CONFIG.gmOwn. Она идёт в Stability, не в Yield.
  const gmOwnQty = (CONFIG.gmOwn && CONFIG.gmOwn.qty) || 0;
  const gmOwnVal = Math.min(gmBtcValAll, gmOwnQty * (g.btcPrice || 0));
  const gmBtcVal = gmBtcValAll - gmOwnVal; // заёмная часть GM BTC (Yield)
  const gmEthVal = g.ethPrice && g.ethBal ? g.ethBal * g.ethPrice : 0;
  const uniClmmVal = state.uniswap?.positionValueUSD || 0;
  const uniClmmFees = state.uniswap?.feesValueUSD || 0;
  // Aero CL50 на Arc (вторая половина CLMM, 05.11.2026) + остатки на кошельке Arc после депозита — всё заёмное, Yield
  const aeroClmmVal = state.aero?.positionValueUSD || 0;
  const aeroRewards = state.aero?.rewardsValueUSD || 0;
  const arcIdle = ((state.walletArc || {})['WETH']?.amount || 0) * (p.ETH || 0) + ((state.walletArc || {})['USDC']?.amount || 0);
  const clmmTotal = uniClmmVal + uniClmmFees + aeroClmmVal + aeroRewards + arcIdle;

  // ===== PT делится на свою и заёмную часть (см. CONFIG.ptBorrowed) =====
  // Заёмный PT — это резерв Yield Zone (30% сплита), а НЕ Stability.
  const ptTotalValue = state.pendle?.ptValue || 0;
  const ptPriceNow = state.pendle?.ptPrice || 0;
  const ptBorrowedQty = (CONFIG.ptBorrowed && CONFIG.ptBorrowed.qty) || 0;
  const ptBorrowedValue = Math.min(ptTotalValue, ptBorrowedQty * ptPriceNow);
  const ptOwnValue = ptTotalValue - ptBorrowedValue;

  const yieldValue = gmBtcVal + gmEthVal + clmmTotal + ptBorrowedValue;

  // Stability: ТОЛЬКО свои стейблы + СВОЯ часть PT
  const arbStables = (w['USDC']?.amount || 0) + (w['USDC.e']?.amount || 0) + (w['USDT']?.amount || 0);
  const ethMainStables = (state.walletETHMain['USDT']?.amount || 0) + (state.walletETHMain['USDC']?.amount || 0);
  const baseStables = ((state.walletBase || {})['USDC']?.amount || 0);
  const usdgWallet = (w['USDG']?.amount || 0);                      // USDG на кошельке Arbitrum (до депозита в Morpho)
  const morphoVal = (state.morpho && state.morpho.assets) || 0;      // Morpho vault (ликвидный резерв)
  const gmxAccountUSDC = (g.accountUSDC || 0);                       // USDC на счёте GMX
  const stabilityValue = arbStables + usdgWallet + ethMainStables + baseStables + aaveStables + ptOwnValue + morphoVal + gmOwnVal + gmxAccountUSDC;

  const totalPortfolio = growthValue + yieldValue + stabilityValue;
  const debt = a.debt || 0;

  // СОБСТВЕННЫЙ КАПИТАЛ = все активы − долг Aave.
  // Раньше здесь было growthValue + stabilityValue — это ЗАВЫШАЛО капитал, потому что
  // после CGS-циклов заёмные деньги физически переезжают в Growth (продали GM → WBTC в залог).
  // Долг при этом никуда не делся. По SKILL.md: «Заёмные средства НЕ входят в расчёт 70/30,
  // они сверху собственного капитала» — значит заёмную часть внутри Growth надо вычитать.
  const ownCapital = totalPortfolio - debt;
  // netYield = сколько Yield Zone стоит СВЕРХ долга, который её финансирует.
  //   netYield < 0 → долг больше Yield: разница физически сидит в Growth
  //                  (CGS-цикл: продали GM → BTC в залог). Вычитаем из своей части Growth.
  //   netYield > 0 → Yield заработал больше долга: излишек — своя прибыль, прибавляем к Growth.
  // Без этого тождество «Growth свои + Stability = собственный капитал» не сходится.
  const netYield = yieldValue - debt;
  const growthOwn = growthValue + netYield;
  const borrowedInGrowth = netYield < 0 ? -netYield : 0;   // заёмное внутри Growth
  const yieldSurplus  = netYield > 0 ?  netYield : 0;      // прибыль Yield сверх долга

  // Сохраняем для карточки «Вложено своих» и DCA-трекера
  state.zones = { growth: growthValue, growthOwn, borrowedInGrowth, yield: yieldValue,
                  stability: stabilityValue, own: ownCapital, total: totalPortfolio,
                  netWorth: ownCapital, debt,
                  gm: gmBtcVal + gmEthVal, clmm: clmmTotal,
                  clmmUni: uniClmmVal + uniClmmFees, clmmAero: aeroClmmVal + aeroRewards, arcIdle,
                  ptOwn: ptOwnValue, ptBorrowed: ptBorrowedValue, aaveStables, aaveStablesInCollateral,
                  gmOwn: gmOwnVal, morpho: morphoVal, usdgWallet, gmxAccountUSDC };
  return { a, g, w, p, btcNativeUSD, growthValue, gmBtcValAll, gmOwnQty, gmOwnVal, gmBtcVal, gmEthVal, uniClmmVal, uniClmmFees, aeroClmmVal, aeroRewards, arcIdle, clmmTotal, ptTotalValue, ptPriceNow, ptBorrowedQty, ptBorrowedValue, ptOwnValue, yieldValue, arbStables, ethMainStables, baseStables, usdgWallet, morphoVal, gmxAccountUSDC, stabilityValue, totalPortfolio, debt, ownCapital, netYield, growthOwn, borrowedInGrowth, yieldSurplus, aaveStables, aaveStablesInCollateral };
}

// ======= «ВЛОЖЕНО СВОИХ»: итоги =======
// now = собственный капитал сейчас, v0 = стоимость портфеля на CGS_START (страница берёт её из portfolioSeries).
function computeCapital(now, v0) {
  const ci = CONFIG.capitalIn;
  if (!ci || !ci.deposits) return null;
  const gross = ci.deposits.reduce((s, d) => s + (d.usd || 0), 0);
  const withdrawn = (ci.withdrawals || []).reduce((s, d) => s + (d.usd || 0), 0);
  const net = gross - withdrawn;
  const pnl = (now != null) ? now - net : null;
  const pct = (pnl != null && net > 0) ? (pnl / net * 100) : null;
  let pre = null, post = null, postBase = null;
  if (now != null && v0 > 0) {
    const sumTo = (arr, f) => (arr || []).filter(f).reduce((s, d) => s + (d.usd || 0), 0);
    const inBefore = sumTo(ci.deposits, d => d.date <= CGS_START) - sumTo(ci.withdrawals, d => d.date <= CGS_START);
    const inAfter  = sumTo(ci.deposits, d => d.date >  CGS_START) - sumTo(ci.withdrawals, d => d.date >  CGS_START);
    pre = v0 - inBefore; post = now - v0 - inAfter; postBase = v0 + inAfter;
  }
  return { gross, withdrawn, net, now, pnl, pct, pre, post, postBase,
           postPct: post != null && postBase ? post / postBase * 100 : null,
           last: ci.deposits[ci.deposits.length - 1], count: ci.deposits.length };
}

// Стоимость на CGS_START без браузера: та же точка, что portfolioSeries(...).port[i0] на странице
// (модель минус calibrateMinus, округление). Снимки localStorage на 20.03 не пишутся (журнал начат позже).
function cgsStartValue() {
  const VH = CONFIG.valueHistory; if (!VH || !VH.values) return null;
  const i0 = Math.round((Date.parse(CGS_START) - Date.parse(VH.start)) / 86400000);
  if (!(i0 > 0) || i0 >= VH.values.length || VH.values[i0] == null) return null;
  return Math.round(VH.values[i0] - (VH.calibrateMinus || 0));
}

// ======= ОБНОВЛЕНИЕ ДАННЫХ: все источники, повтор, таймаут, журнал источников =======
// sources[имя] = { ok, at, err }. Источник, который упал (или вернул ошибку внутри), делает итог неполным:
// complete = false. Страница и сервер видят одно и то же.
let SRC_WARN = {};
function srcWarn(name, e) { SRC_WARN[name] = (e && e.message) || String(e); }
async function refresh(opts = {}) {
  const onEach = opts.onEach || (() => {});
  const sources = {};
  SRC_WARN = {};
  let failed = 0;
  state.snapshotOK = false;
  const now = () => new Date().toISOString();
  async function run(name, fn, ms = 15000, tries = 2) {
    for (let t = 1; t <= tries; t++) {
      let timer;
      try {
        await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), ms); })]);
        clearTimeout(timer);
        sources[name] = { ok: true, at: now(), err: null };
        onEach();
        return;
      } catch (e) {
        clearTimeout(timer);
        if (t === tries) { failed++; sources[name] = { ok: false, at: now(), err: e.message }; console.warn(fn.name + ':', e.message); }
      }
    }
  }
  // Prices first (needed by others for display), then rest in parallel
  await run('prices', fetchPrices, 10000);
  await Promise.allSettled([
    run('aave', fetchAave),
    run('aaveReserves', fetchAaveReserves),
    run('gm', fetchGMTokens),
    run('wallets', fetchWalletBalances),
    run('pendle', fetchPendlePT),
    run('morpho', fetchMorpho),
    run('uniswap', fetchUniswapV3Position),
    run('aero', fetchAeroPosition),
  ]);
  for (const [k, err] of Object.entries(SRC_WARN)) sources[k] = { ok: false, at: now(), err };
  state.lastUpdate = new Date();
  state.error = null;
  state.snapshotOK = failed === 0;
  if (failed) console.warn('snapshot skipped: ' + failed + ' fetch(es) failed');
  state.sources = sources;
  state.complete = Object.values(sources).every(s => s.ok);
  return { sources, complete: state.complete, failed };
}

// Полный снимок без страницы (сервер дашборда): провайдеры, данные, расчёт.
async function snapshot() {
  await initProviders();
  const r = await refresh();
  computeZones();
  const z = state.zones, a = state.aave || {};
  return {
    at: new Date().toISOString(), buildId: CONFIG.buildId, complete: r.complete, sources: r.sources,
    zones: z, aave: { hf: a.hf, collateral: a.collateral, debt: a.debt },
    prices: { BTC: state.prices.BTC, ETH: state.prices.ETH },
    capital: computeCapital(z.netWorth, cgsStartValue()),
    targets: { growth: CONFIG.targetGrowth, stability: CONFIG.targetStability },
  };
}

const DefiCore = { CONFIG, get state() { return state; }, initProviders, refresh, computeZones, computeCapital, cgsStartValue, snapshot };
if (typeof window !== 'undefined') window.DefiCore = DefiCore;
if (typeof module !== 'undefined' && module.exports) module.exports = DefiCore;
