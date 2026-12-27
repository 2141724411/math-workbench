// V5.0 内容补充：公式符号说明、讲解视频配置、交互式推导。
// 这些数据随构建写入 public/content/{symbols,videos,derivations}.json，并在构建期做结构与 KaTeX 校验。

/** 公式符号说明：按公式名称匹配（公式速查 / 学习章节共用） */
export const symbolGuide = {
  '两个重要极限': [
    { tex: 'x\\to 0', name: '趋近于 0', read: 'x 趋近于 0', meaning: 'x 越来越接近 0，但不必等于 0' },
    { tex: '\\sin x', name: '正弦', read: '三 x', meaning: '角 x 的正弦值，x 用弧度' },
    { tex: 'e', name: '自然常数', read: 'e', meaning: '约等于 2.71828 的常数' },
    { tex: '\\infty', name: '无穷大', read: '无穷大', meaning: '表示变得越来越大，不是一个具体数' }
  ],
  '常用等价无穷小': [
    { tex: 'x\\to 0', name: '趋近条件', read: 'x 趋近于 0', meaning: '下面的替换只在这个条件下成立' },
    { tex: '\\sim', name: '等价无穷小', read: '等价于', meaning: '两式相除的极限为 1，乘除时可以直接替换' }
  ],
  '极限存在充要条件': [
    { tex: '\\lim_{x\\to x_0^-}', name: '左极限', read: 'x 从左边趋近 x₀ 的极限', meaning: '只从比 x₀ 小的方向靠近' },
    { tex: '\\lim_{x\\to x_0^+}', name: '右极限', read: 'x 从右边趋近 x₀ 的极限', meaning: '只从比 x₀ 大的方向靠近' }
  ],
  '收敛数列性质': [
    { tex: 'x_n\\to a', name: '数列收敛于 a', read: '当 n 趋于无穷时 xₙ 趋于 a', meaning: '项数越多，项越接近同一个数 a' },
    { tex: '|x_n-a|<\\varepsilon', name: '误差小于 ε', read: 'xₙ 与 a 的距离小于 ε', meaning: '无论要求多小的误差 ε，足够往后都能满足' }
  ],
  '基本导数公式': [
    { tex: "\\frac{d}{dx}", name: '求导', read: '对 x 求导', meaning: '看函数值随 x 变化有多快' },
    { tex: "n", name: '指数 / 幂次', read: 'n 次幂', meaning: '在幂函数里就是 x 的指数' }
  ],
  '拉格朗日中值定理': [
    { tex: 'f(\\xi)', name: '中值点函数值', read: 'f 在 ξ 处的值', meaning: '区间内部某一点的函数值' },
    { tex: "\\xi", name: '中值点', read: '读作克西', meaning: '夹在 a 与 b 之间的某个数' }
  ],
  '柯西中值定理': [
    { tex: "g'(\\xi)", name: '分母导数', read: 'g 在 ξ 的导数', meaning: '两个函数各自变化率的比值' },
    { tex: "\\xi\\in(a,b)", name: 'ξ 属于开区间', read: 'ξ 在 a 与 b 之间', meaning: '不包含端点' }
  ],
  '乙': [],
  '和差角与倍角公式': [
    { tex: '\\alpha,\\beta', name: '角', read: '阿尔法、贝塔', meaning: '两个任意角度（弧度）' }
  ],
  '二倍角与和差化积': [
    { tex: '\\tan\\alpha', name: '正切', read: '坦 α', meaning: '正弦除以余弦' }
  ],
  '基本积分表（一）': [
    { tex: '\\int', name: '积分号', read: '求不定积分', meaning: '找谁求导之后等于被积函数' },
    { tex: 'C', name: '积分常数', read: '常数 C', meaning: '不定积分结果都要加，因为常数求导为 0' }
  ],
  '分部积分与牛顿–莱布尼茨': [
    { tex: '\\int_a^b', name: '定积分', read: '从 a 到 b 的定积分', meaning: '曲线下的有向面积' },
    { tex: 'F(b)-F(a)', name: '原函数作差', read: 'F 在 b 减 F 在 a', meaning: '用上、下限代入原函数相减' }
  ],
  '变限积分求导': [
    { tex: '\\frac{d}{dx}\\int_a^{x}', name: '变上限求导', read: '对上限求导', meaning: '先换上限，再乘上限的导数' }
  ],
  '华里士（Wallis）公式': [
    { tex: '!!', name: '双阶乘', read: '双阶乘', meaning: '跳着乘：n!! = n·(n-2)·(n-4)…' }
  ],
  '空间两点距离': [
    { tex: "(x_1,y_1,z_1)", name: '第一个点', read: '点 P₁ 的坐标', meaning: '三维空间里的一个位置' },
    { tex: 'd', name: '距离', read: '距离 d', meaning: '两点之间直线长度' }
  ],
  '数量积与夹角': [
    { tex: '\\vec a\\cdot\\vec b', name: '数量积', read: 'a 点乘 b', meaning: '结果为数，用来算夹角和判断垂直' }
  ],
  '向量积（叉积）': [
    { tex: '\\vec a\\times\\vec b', name: '向量积', read: 'a 叉乘 b', meaning: '结果还是向量，方向由右手定则决定' }
  ],
  '混合积': [
    { tex: '(\\vec a,\\vec b,\\vec c)', name: '混合积', read: 'a、b、c 的混合积', meaning: '三个向量张成的平行六面体体积（带符号）' }
  ],
  '点到平面距离': [
    { tex: 'Ax+By+Cz+D=0', name: '平面方程', read: '平面的一般式', meaning: 'A、B、C 是法向量的坐标' },
    { tex: "\\sqrt{A^2+B^2+C^2}", name: '法向量长度', read: '根号下 A 方加 B 方加 C 方', meaning: '把点代入后的值归一到单位向量' }
  ],
  '极坐标二重积分': [
    { tex: 'r\\,dr\\,d\\theta', name: '面积微元', read: 'r 倍的 dr dθ', meaning: '极坐标下多出来的因子 r 是雅可比' },
    { tex: '\\theta', name: '极角', read: '西塔', meaning: '与 x 轴正向的夹角' }
  ],
  '格林公式': [
    { tex: '\\oint_L', name: '闭合曲线积分', read: '沿闭曲线 L 的积分', meaning: '绕一圈的曲线积分' },
    { tex: '\\frac{\\partial Q}{\\partial x}', name: '偏导数', read: 'Q 对 x 的偏导', meaning: '把 y 当常数，只对 x 求导' }
  ],
  '高斯公式与散度': [
    { tex: '\\oiint_{\\Sigma}', name: '曲面积分', read: '闭曲面 Σ 上的曲面积分', meaning: '穿过整个闭合曲面的通量' }
  ],
  '泰勒级数与麦克劳林级数': [
    { tex: '\\sum_{n=0}^{\\infty}', name: '求和', read: '从 n 等于 0 加到无穷', meaning: '把所有项累加起来' },
    { tex: "f^{(n)}(0)", name: 'n 阶导数', read: 'f 在 0 处的 n 阶导数', meaning: '连续求 n 次导再代 0' },
    { tex: 'n!', name: '阶乘', read: 'n 的阶乘', meaning: 'n·(n-1)·…·1' }
  ],
  '欧拉公式': [
    { tex: 'i', name: '虚数单位', read: 'i', meaning: '平方等于 −1 的数' }
  ],
  '一阶线性微分方程': [
    { tex: 'P(x),Q(x)', name: '系数与自由项', read: 'P(x) 和 Q(x)', meaning: '只含 x 的已知函数' },
    { tex: 'e^{\\int P(x)dx}', name: '积分因子', read: 'e 的积分次方', meaning: '乘上去让左边变成一个导数的整体' }
  ],
  '二阶常系数齐次：不等实根': [
    { tex: 'r_1,r_2', name: '特征根', read: 'r₁、r₂', meaning: '特征方程的两个不同实根' }
  ],
  '二阶常系数齐次：共轭复根': [
    { tex: '\\alpha\\pm i\\beta', name: '共轭复根', read: '阿尔法加减 i 贝塔', meaning: '实部 α、虚部 β 的一对复数根' }
  ],
  '行列式': [
    { tex: '|A|', name: '行列式', read: 'A 的行列式', meaning: '把方阵压成一个数，判断是否可逆' }
  ],
  '逆矩阵': [
    { tex: 'A^{-1}', name: '逆矩阵', read: 'A 的逆', meaning: '与 A 相乘得单位矩阵的矩阵' }
  ],
  '矩阵的秩': [
    { tex: 'r(A)', name: '矩阵的秩', read: 'A 的秩', meaning: '行阶梯形里非零行的个数' }
  ],
  '特征值与特征向量': [
    { tex: 'A\\xi=\\lambda\\xi', name: '特征方程', read: 'A 乘 ξ 等于 λ 乘 ξ', meaning: '往某个方向拉，只改变长度不改变方向' },
    { tex: '\\lambda', name: '特征值', read: '拉姆达', meaning: '那个方向上的伸缩倍数' }
  ],
  '特征多项式': [
    { tex: '|A-\\lambda E|', name: '特征多项式', read: 'A 减 λ 倍单位矩阵的行列式', meaning: '令它等于 0 就能解出特征值' }
  ],
  '迹与行列式': [
    { tex: '\\operatorname{tr}(A)', name: '迹', read: 'A 的迹', meaning: '主对角线元素之和，等于特征值之和' }
  ],
  '条件概率': [
    { tex: 'P(B\\mid A)', name: '条件概率', read: '在 A 发生的条件下 B 的概率', meaning: '把样本空间缩到 A 里面再看 B' }
  ],
  '贝叶斯公式': [
    { tex: 'P(A_k\\mid B)', name: '后验概率', read: 'B 发生来自原因 Aₖ 的概率', meaning: '已知结果反推原因' }
  ],
  '二项分布': [
    { tex: 'X\\sim B(n,p)', name: '二项分布', read: 'X 服从参数 n、p 的二项分布', meaning: 'n 次独立试验里成功的次数' }
  ],
  '正态分布': [
    { tex: "N(\\mu,\\sigma^2)", name: '正态分布', read: '均值为 μ、方差为 σ² 的正态分布', meaning: '钟形曲线，μ 定中心，σ 定胖瘦' }
  ],
  '数学期望': [
    { tex: 'E(X)', name: '期望', read: 'X 的数学期望', meaning: '长期平均意义上的取值' }
  ],
  '方差': [
    { tex: 'D(X)', name: '方差', read: 'X 的方差', meaning: '偏离平均值的波动程度' }
  ],
  '协方差与相关系数': [
    { tex: '\\rho_{XY}', name: '相关系数', read: 'X 与 Y 的相关系数', meaning: '线性相关的强弱，取值 −1 到 1' }
  ],
  '中心极限定理': [
    { tex: '\\bar X', name: '样本均值', read: 'X 拔', meaning: '多个独立样本的平均值' }
  ],
  '样本方差': [
    { tex: 'S^2', name: '样本方差', read: 'S 的平方', meaning: '分母是 n−1 的无偏估计' }
  ],
  '极大似然估计': [
    { tex: '\\hat\\theta', name: '估计值', read: '西塔 hat', meaning: '由样本算出来的参数估计' }
  ],
  'p 值': [
    { tex: 'p', name: 'p 值', read: 'p 值', meaning: '原假设成立时，出现当前或更极端结果的概率' }
  ]
};

/** 讲解视频：未逐个核对可访问性的沿用 B 站搜索入口（kind=search, status=unverified），
 *  具体视频仅在确认可打开后写入；找不到具体视频的知识点保留搜索入口。 */
export const videoItems = [
  { id: 'v-calc-01', kpId: 'calculus.limit.lhopital', title: '洛必达法则 期末速通（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E6%B4%9B%E5%BF%85%E8%BE%BE%E6%B3%95%E5%88%99', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-02', kpId: 'calculus.limit.equivalent', title: '等价无穷小替换（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E7%AD%89%E4%BB%B7%E6%97%A0%E7%A9%B7%E5%B0%8F', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-03', kpId: 'calculus.limit.two-important', title: '两个重要极限（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E4%B8%A4%E4%B8%AA%E9%87%8D%E8%A6%81%E6%9E%81%E9%99%90', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-04', kpId: 'calculus.derivative.definition', title: '导数定义与几何意义（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E5%AF%BC%E6%95%B0%E5%AE%9A%E4%B9%89', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-05', kpId: 'calculus.integral.substitution', title: '凑微分与换元积分（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E6%8D%A2%E5%85%83%E7%A7%AF%E5%88%86', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-06', kpId: 'calculus.taylor', title: '泰勒公式（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E6%B3%B0%E5%8B%92%E5%85%AC%E5%BC%8F', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-07', kpId: 'calculus.ode.first-order-linear', title: '一阶线性微分方程（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E4%B8%80%E9%98%B6%E7%BA%BF%E6%80%A7%E5%BE%AE%E5%88%86%E6%96%B9%E7%A8%8B', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-calc-08', kpId: 'calculus.series.taylor-series', title: '幂级数与泰勒展开（B站）', url: 'https://search.bilibili.com/all?keyword=CDTU%E9%AB%98%E6%95%B0%E4%B8%8D%E6%8C%82%E7%A7%91%20%E5%B9%82%E7%BA%A7%E6%95%B0', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-la-01', kpId: 'linear.determinant', title: '行列式与展开（B站）', url: 'https://search.bilibili.com/all?keyword=%E7%BA%BF%E6%80%A7%E4%BB%A3%E6%95%B0%20%E8%A1%8C%E5%88%97%E5%BC%8F', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-la-02', kpId: 'linear.eigen', title: '特征值与特征向量（B站）', url: 'https://search.bilibili.com/all?keyword=%E7%BA%BF%E6%80%A7%E4%BB%A3%E6%95%B0%20%E7%89%B9%E5%BE%81%E5%80%BC', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-pr-01', kpId: 'probability.conditional', title: '条件概率与全概率公式（B站）', url: 'https://search.bilibili.com/all?keyword=%E6%A6%82%E7%8E%87%E8%AE%BA%20%E6%9D%A1%E4%BB%B6%E6%A6%82%E7%8E%87', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' },
  { id: 'v-pr-02', kpId: 'probability.normal', title: '正态分布（B站）', url: 'https://search.bilibili.com/all?keyword=%E6%A6%82%E7%8E%87%E8%AE%BA%20%E6%AD%A3%E6%80%81%E5%88%86%E5%B8%83', provider: 'bilibili', kind: 'search', status: 'unverified', checkedAt: '2026-12-27', note: '搜索入口，未逐个核对视频' }
];

/** 交互式推导（6 个核心知识点），每步可展开/回退/高亮 */
export const derivations = [
  {
    id: 'deriv-lim-sin',
    kpId: 'calculus.limit.two-important',
    title: '为什么 lim(x→0) sin x / x = 1',
    steps: [
      { title: '画单位圆，比较面积', formula: 'S_{\\triangle OAB}<S_{\\rm 扇形}<S_{\\triangle OAT}', explain: '在单位圆上取角 x，把「三角形面积 < 扇形面积 < 外切三角形面积」写出来，这是夹逼的起点。' },
      { title: '写出三块面积', formula: '\\tfrac12\\sin x<\\tfrac12 x<\\tfrac12\\tan x', explain: '三角形面积 = ½·底·高；扇形面积 = ½·半径²·角 = ½x；外切三角形高是 tan x。' },
      { title: '同除以 ½sin x', formula: '1<\\frac{x}{\\sin x}<\\frac{1}{\\cos x}', explain: '除以正数不改变不等号方向，得到关于 sin x / x 的夹逼形式。' },
      { title: '取倒数并夹逼', formula: '\\cos x<\\frac{\\sin x}{x}<1', explain: '取倒数把 sin x / x 夹在中间；当 x→0 时 cos x→1，两边都趋于 1。' },
      { title: '结论', formula: '\\lim_{x\\to0}\\frac{\\sin x}{x}=1', explain: '由夹逼准则，中间项也只能趋于 1。这就是第一个重要极限。' }
    ]
  },
  {
    id: 'deriv-lim-e',
    kpId: 'calculus.limit.two-important',
    title: '为什么 lim(x→∞) (1+1/x)^x = e',
    steps: [
      { title: '先看数列情形', formula: 'a_n=\\left(1+\\frac1n\\right)^n', explain: 'e 的最常见定义就是 n 趋于无穷时这个数列的极限。' },
      { title: '证明单调递增', formula: '\\frac{a_{n+1}}{a_n}>1', explain: '用二项式展开比较相邻项，能证明数列严格递增（也可用平均值不等式）。' },
      { title: '证明有上界', formula: 'a_n<1+1+\\frac12+\\frac1{3!}+\\cdots<3', explain: '展开后每项小于几何级数的项，所以数列有上界。' },
      { title: '单调有界 → 收敛', formula: '\\lim_{n\\to\\infty}a_n=e', explain: '单调有界数列必收敛，这个极限就定义为 e。' },
      { title: '推广到函数', formula: '\\lim_{x\\to\\infty}\\left(1+\\frac1x\\right)^x=e', explain: '用夹逼把函数极限夹在两个数列之间，即得第二个重要极限。' }
    ]
  },
  {
    id: 'deriv-sin-derivative',
    kpId: 'calculus.derivative.definition',
    title: '导数定义：为什么 (sin x)′ = cos x',
    steps: [
      { title: '写出导数定义', formula: "f'(x)=\\lim_{h\\to0}\\frac{\\sin(x+h)-\\sin x}{h}", explain: '导数就是函数增量的极限，这里把增量记作 h。' },
      { title: '和角公式展开', formula: '\\sin(x+h)=\\sin x\\cos h+\\cos x\\sin h', explain: '把 sin(x+h) 用和角公式拆成两项。' },
      { title: '代入并整理', formula: '\\frac{\\sin x(\\cos h-1)+\\cos x\\sin h}{h}', explain: '分子按 sin x 和 cos x 归并。' },
      { title: '用两个重要极限', formula: '\\lim_{h\\to0}\\frac{\\cos h-1}{h}=0,\\ \\lim_{h\\to0}\\frac{\\sin h}{h}=1', explain: '第一项趋于 0（1−cos h ~ h²/2），第二项趋于 1。' },
      { title: '结论', formula: "(\\sin x)'=\\cos x", explain: '代入后只剩 cos x，所以正弦的导数是余弦。' }
    ]
  },
  {
    id: 'deriv-taylor-exp',
    kpId: 'calculus.taylor',
    title: '泰勒展开：eˣ ≈ 1 + x + x²/2 + x³/6',
    steps: [
      { title: '思路：用多项式逼近', formula: 'e^x\\approx a_0+a_1x+a_2x^2+a_3x^3', explain: '在 x=0 附近，找一个多项式让它与原函数尽量「贴」在一起。' },
      { title: '在 0 点取值', formula: 'a_0=e^0=1', explain: 'x=0 时多项式必须等于原函数值 1。' },
      { title: '要求一阶导数相等', formula: "a_1=\left.(e^x)'\right|_{x=0}=1", explain: '一次项系数由一阶导数在 0 处的值决定。' },
      { title: '要求二阶、三阶导相等', formula: '2a_2=e^0=1,\\ 6a_3=e^0=1', explain: '每多匹配一阶导数，就多一个系数；n 次项系数是 f⁽ⁿ⁾(0)/n!。' },
      { title: '写出展开式', formula: 'e^x=1+x+\\frac{x^2}{2!}+\\frac{x^3}{3!}+\\cdots', explain: '所有阶导数在 0 处都是 1，所以系数就是 1/n!。' }
    ]
  },
  {
    id: 'deriv-polar-jacobian',
    kpId: 'calculus.integral.polar-double',
    title: '二重积分换元：为什么 dxdy = r dr dθ',
    steps: [
      { title: '极坐标变换', formula: 'x=r\\cos\\theta,\\ y=r\\sin\\theta', explain: '把平面上的点用「到原点距离 r」和「极角 θ」表示。' },
      { title: '算雅可比行列式', formula: 'J=\\begin{vmatrix}\\cos\\theta&-r\\sin\\theta\\\\\\sin\\theta&r\\cos\\theta\\end{vmatrix}=r', explain: '变换后面积微元要乘行列式的绝对值，这里正好是 r。' },
      { title: '面积微元', formula: 'dx\\,dy=r\\,dr\\,d\\theta', explain: '所以极坐标下二重积分要写 ∫∫ f(r cosθ, r sinθ) r dr dθ。' },
      { title: '定限规则', formula: '\\theta\\in[\\alpha,\\beta],\\ r\\in[r_1(\\theta),r_2(\\theta)]', explain: '先扫角度，再从原点沿径向穿入、穿出。' }
    ]
  },
  {
    id: 'deriv-point-plane-distance',
    kpId: 'calculus.geometry.point-plane-distance',
    title: '点到平面距离公式怎么来的',
    steps: [
      { title: '设点与平面', formula: 'P_0(x_0,y_0,z_0),\\ Ax+By+Cz+D=0', explain: '平面法向量是 n=(A,B,C)，它垂直于平面。' },
      { title: '在平面上任取一点', formula: 'P_1(x_1,y_1,z_1)', explain: '只要在平面上，满足 Ax₁+By₁+Cz₁+D=0。' },
      { title: '构造向量并投影', formula: 'd=\\left|\\frac{\\vec{P_1P_0}\\cdot\\vec n}{|\\vec n|}\\right|', explain: '距离就是两点向量在法向量方向上的投影长度。' },
      { title: '化简', formula: 'd=\\frac{|Ax_0+By_0+Cz_0+D|}{\\sqrt{A^2+B^2+C^2}}', explain: '代入平面上点的方程消去常数项，得到记忆中的公式。' }
    ]
  }
];
