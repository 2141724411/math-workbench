// V5.0 知识点规范化：把 711 题的自由文本 kp 归并成约 140 个规范知识点。
// 规则：先按主题词条做包含匹配（长词优先），匹配不到时落到「模块 + 通识」知识点；
// 原始 kp 字符串始终保留在别名列表里，便于追溯与旧数据兼容。

/** 规范知识点：id, subject, name, topic(模块), aliases(包含匹配词), weight(考纲权重) */
const KP_RULES = [
  // ---- 高数 · 极限与连续 ----
  { id: 'calc.limit.definition', subject: 'calculus', name: '极限的定义与性质', topic: 'limit', aliases: ['极限定义', '极限性质', '数列极限性质', '数列极限', '极限存在条件', '极限不存在', '极限运算法则', '极限·有界量', '有界量', '无穷大与有界量', '无穷小量', '无穷小与无穷大', '无穷小比较', '无穷小阶', '无穷小', '无穷小阶的比较'], weight: 0.08, summary: '极限是「越来越接近」的精确说法；有界量乘无穷小仍为无穷小。' },
  { id: 'calc.limit.equivalent', subject: 'calculus', name: '等价无穷小替换', topic: 'limit', aliases: ['等价无穷小'], weight: 0.06, summary: '乘除因子可替换，加减项慎用。' },
  { id: 'calc.limit.lhopital', subject: 'calculus', name: '洛必达法则', topic: 'limit', aliases: ['洛必达'], weight: 0.06, summary: '0/0 或 ∞/∞ 型先判型、再化简、再求导。' },
  { id: 'calc.limit.two-important', subject: 'calculus', name: '两个重要极限', topic: 'limit', aliases: ['重要极限', '幂指函数极限'], weight: 0.05, summary: 'sin x/x → 1 与 (1+1/x)^x → e。' },
  { id: 'calc.limit.taylor', subject: 'calculus', name: '泰勒公式求极限', topic: 'limit', aliases: ['泰勒公式求极限', '极限计算·泰勒'], weight: 0.04, summary: '用泰勒展开处理极限，阶数要匹配到非零项。' },
  { id: 'calc.limit.continuity', subject: 'calculus', name: '连续与间断点', topic: 'limit', aliases: ['间断点', '连续性', '连续与无穷小', '分段函数连续', '分段函数极限', '左右极限', '单侧极限', '连续'], weight: 0.06, summary: '先看左右极限，再判相等与函数值。' },
  { id: 'calc.limit.zero-point', subject: 'calculus', name: '零点定理', topic: 'limit', aliases: ['零点定理'], weight: 0.03, summary: '构造连续函数 + 端点异号 → 至少一个根。' },
  { id: 'calc.limit.compute', subject: 'calculus', name: '极限计算技巧', topic: 'limit', aliases: ['极限计算', '根式极限', '通分求极限', '根式有理化', '极限计算·三角', '极限计算·等价', '分段函数极限', '无穷远处极限', '无穷大比阶', '函数性质', '函数定义域', '函数相同判定', '复合函数'], weight: 0.05, summary: '通分、有理化、抓大头、换元，先化简再求极限。' },
  // ---- 高数 · 一元微分 ----
  { id: 'calc.deriv.definition', subject: 'calculus', name: '导数定义与可导性', topic: 'deriv', aliases: ['导数定义', '可导', '可微', '分段函数可导', '可导与连续', '可微定义', '导数几何意义'], weight: 0.08, summary: '导数 = 增量比的极限；可导必连续，连续不一定可导。' },
  { id: 'calc.deriv.chain', subject: 'calculus', name: '复合函数求导', topic: 'deriv', aliases: ['复合函数求导', '复合函数二阶导', '导数计算', '幂指函数求导', '对数求导法', '乘积求导'], weight: 0.06, summary: '由外向内逐层乘；幂指函数先取对数。' },
  { id: 'calc.deriv.implicit', subject: 'calculus', name: '隐函数求导', topic: 'deriv', aliases: ['隐函数求导'], weight: 0.05, summary: '两边同时对 x 求导，再解出 y′。' },
  { id: 'calc.deriv.parametric', subject: 'calculus', name: '参数方程求导', topic: 'deriv', aliases: ['参数方程'], weight: 0.05, summary: '一阶 dy/dx = y′/x′；二阶再除一次 x′。' },
  { id: 'calc.deriv.higher', subject: 'calculus', name: '高阶导数', topic: 'deriv', aliases: ['高阶导数', '莱布尼茨', '麦克劳林'], weight: 0.05, summary: '找规律或用莱布尼茨公式。' },
  { id: 'calc.deriv.differential', subject: 'calculus', name: '微分与线性近似', topic: 'deriv', aliases: ['微分计算', '微分'], weight: 0.03, summary: 'dy = f′(x)dx，用于近似与误差估计。' },
  { id: 'calc.deriv.mvt', subject: 'calculus', name: '中值定理', topic: 'deriv', aliases: ['中值定理', '罗尔定理', '拉格朗日', '柯西中值'], weight: 0.06, summary: '罗尔 → 拉格朗日 → 柯西，逐层推广。' },
  { id: 'calc.deriv.taylor', subject: 'calculus', name: '泰勒展开', topic: 'deriv', aliases: ['泰勒公式', '麦克劳林公式'], weight: 0.07, summary: '在一点附近用多项式逼近函数。' },
  { id: 'calc.deriv.monotonic', subject: 'calculus', name: '单调性与凹凸性', topic: 'deriv', aliases: ['单调', '凹凸', '拐点', '函数性态', '渐近线', '极值', '最值', '极值判别', '极值的必要条件', '零点个数', '构造辅助函数'], weight: 0.08, summary: '单调看一阶导，凹凸看二阶导；驻点、不可导点、二阶导为零点都要进表。' },
  { id: 'calc.deriv.tangent', subject: 'calculus', name: '切线与法线', topic: 'deriv', aliases: ['切线', '法线'], weight: 0.05, summary: '切线斜率就是导数值；点在不在曲线上要先确认。' },
  { id: 'calc.deriv.basic', subject: 'calculus', name: '导数基本公式', topic: 'deriv', aliases: ['导数与积分公式', '一元微分学', '函数方程与导数', '导数计算', '导数几何意义', '导数与积分公式'], weight: 0.03, summary: '基本初等函数的导数表要背熟。' },
  // ---- 高数 · 一元积分 ----
  { id: 'calc.integral.substitution', subject: 'calculus', name: '换元积分与凑微分', topic: 'integral', aliases: ['换元积分', '凑微分', '定积分换元', '定积分·对称性与换元', '换元与分部积分', '定积分换元与符号判断'], weight: 0.08, summary: '凑微分三步：认内层 → 找导数 → 补系数；定积分换元要换限。' },
  { id: 'calc.integral.by-parts', subject: 'calculus', name: '分部积分', topic: 'integral', aliases: ['分部积分', '不定积分·分部积分', '定积分·分部积分', '定积分与分部积分', '不定积分·乘积求导', '原函数与乘积求导', '原函数与乘积求导逆用'], weight: 0.06, summary: '反对幂指三：先积哪个后积哪个。' },
  { id: 'calc.integral.indefinite', subject: 'calculus', name: '不定积分与基本积分表', topic: 'integral', aliases: ['不定积分', '原函数与链式法则', '原函数与导数', '微分与积分', '不定积分定义', '不定积分微分', '原函数', '一元积分学'], weight: 0.05, summary: '求不定积分先认表，结果别忘加 C。' },
  { id: 'calc.integral.definite', subject: 'calculus', name: '定积分与性质', topic: 'integral', aliases: ['定积分计算', '定积分性质', '定积分比较', '定积分几何意义', '分段函数定积分', '对称性', '对称性·奇偶函数积分', '定积分换元与符号判断', '定积分·对称性与换元', '积分计算辨析', '积分与反常积分性质', '定积分换元'], weight: 0.06, summary: '定积分是带符号面积，对称区间先看奇偶。' },
  { id: 'calc.integral.variable-limit', subject: 'calculus', name: '变限积分求导', topic: 'integral', aliases: ['变上限积分', '变限积分', '变限积分极限', '变限积分与等价无穷小', '定积分换元与变限积分'], weight: 0.05, summary: '上限代入再乘上限导数，下限同理减。' },
  { id: 'calc.integral.improper', subject: 'calculus', name: '反常积分', topic: 'integral', aliases: ['反常积分', '积分与反常积分性质'], weight: 0.04, summary: '先化极限再判敛散，不要直接代入无穷。' },
  { id: 'calc.integral.geometry', subject: 'calculus', name: '面积与旋转体体积', topic: 'integral', aliases: ['面积', '旋转体体积', '平面图形', '弧长', '函数的平均值'], weight: 0.06, summary: '面积上减下、右减左；旋转体用圆盘或柱壳。' },
  { id: 'calc.integral.physical', subject: 'calculus', name: '定积分物理应用', topic: 'integral', aliases: ['变力做功', '求功', '求位移', '求质量', '物理应用'], weight: 0.04, summary: '微元法：选 x 定限 → 取微元 → 写积分。' },
  // ---- 高数 · 应用 / 微分方程 ----
  { id: 'calc.apply.maxmin', subject: 'calculus', name: '最值与应用题', topic: 'apply', aliases: ['最值', '极值应用', '函数最值应用', '最值问题', '边际成本', '指数衰减', '最大值极限', '面积反求参数', '指数衰减模型'], weight: 0.06, summary: '设变量 → 写目标函数 → 消元 → 求导找驻点 → 比端点。' },
  { id: 'calc.apply.single', subject: 'calculus', name: '综合应用题', topic: 'apply', aliases: ['综合应用'], weight: 0.03, summary: '把文字翻译成函数关系，是应用题的第一步。' },
  { id: 'calc.ode.separable', subject: 'calculus', name: '可分离变量方程', topic: 'ode', aliases: ['可分离变量', '分离变量', '变量代换', '几何应用'], weight: 0.05, summary: '两边各积各的，常数只写一个 C。' },
  { id: 'calc.ode.linear-first', subject: 'calculus', name: '一阶线性微分方程', topic: 'ode', aliases: ['一阶线性', '一阶方程', '伯努利', '欧拉方程', '可降阶'], weight: 0.05, summary: '套通解公式：外面负、里面正。' },
  { id: 'calc.ode.second-order', subject: 'calculus', name: '二阶常系数线性方程', topic: 'ode', aliases: ['二阶常系数', '常系数齐次', '特征方程', '二阶常系数非齐次', '解的结构'], weight: 0.06, summary: '写特征方程 → 按根型写通解 → 非齐次加特解。' },
  { id: 'calc.ode.basic', subject: 'calculus', name: '微分方程概念与初值', topic: 'ode', aliases: ['微分方程阶数', '微分方程的解', '初值问题', '齐次方程', '积分方程', '变量代换'], weight: 0.03, summary: '通解常数个数 = 阶数；初值用来定常数。' },
  // ---- 高数 · 向量几何 ----
  { id: 'calc.vector.product', subject: 'calculus', name: '数量积与向量积', topic: 'vector', aliases: ['数量积', '向量积', '混合积', '向量的模', '投影', '共线', '共面', '单位法向量'], weight: 0.05, summary: '点乘判垂直，叉乘判平行，混合积判共面。' },
  { id: 'calc.vector.plane', subject: 'calculus', name: '平面与直线', topic: 'vector', aliases: ['平面方程', '空间直线', '点面距离', '两平面夹角', '直线与平面', '平面束', '截距式平面', '点到直线的距离', '异面直线'], weight: 0.05, summary: '平面看法向量，直线看方向向量。' },
  { id: 'calc.vector.cquadric', subject: 'calculus', name: '曲面与二次曲面', topic: 'vector', aliases: ['二次曲面', '旋转曲面', '球面方程', '切平面'], weight: 0.03, summary: '先认曲面类型，再写标准方程。' },
  // ---- 高数 · 多元微分 ----
  { id: 'calc.multi.partial', subject: 'calculus', name: '偏导数与全微分', topic: 'mdiff', aliases: ['偏导数', '二阶偏导', '全微分', '混合偏导', '幂指函数的全微分', '齐次函数的偏导'], weight: 0.05, summary: '偏导把其它变量当常数；全微分看是否可微。' },
  { id: 'calc.multi.chain', subject: 'calculus', name: '多元复合与隐函数求导', topic: 'mdiff', aliases: ['复合函数', '隐函数', '二阶混合偏导', '高阶偏导'], weight: 0.05, summary: '画链式图，逐层求导。' },
  { id: 'calc.multi.geometry', subject: 'calculus', name: '空间曲线与曲面的切法', topic: 'mdiff', aliases: ['曲线的切线', '曲面的切平面', '空间曲线的法平面', '切平面与法线'], weight: 0.04, summary: '曲线看切向量，曲面看法向量。' },
  { id: 'calc.multi.direction', subject: 'calculus', name: '方向导数与梯度', topic: 'mdiff', aliases: ['方向导数', '梯度'], weight: 0.04, summary: '梯度方向是增长最快的方向。' },
  { id: 'calc.multi.extrema', subject: 'calculus', name: '多元函数极值', topic: 'mdiff', aliases: ['极值', '拉格朗日', '条件极值', '极值判别', '调和函数', '可微性', '可微与连续', '二元函数的极限', '偏导数与连续性'], weight: 0.06, summary: '驻点 → 二阶判别式 AC−B²；条件极值用拉格朗日乘数法。' },
  // ---- 高数 · 多元积分 ----
  { id: 'calc.multiint.double', subject: 'calculus', name: '二重积分', topic: 'mint', aliases: ['二重积分', '交换积分次序', '直角坐标下二重积分', '对称性'], weight: 0.06, summary: '先画区域，再定次序或换极坐标。' },
  { id: 'calc.multiint.polar', subject: 'calculus', name: '极坐标与三重积分', topic: 'mint', aliases: ['极坐标', '三重积分', '柱坐标', '球坐标'], weight: 0.05, summary: '极坐标别忘因子 r；三重积分看柱/球坐标。' },
  { id: 'calc.multiint.line', subject: 'calculus', name: '曲线积分', topic: 'mint', aliases: ['曲线积分', '格林公式', '路径无关', '全微分求积'], weight: 0.05, summary: '第一类看弧长，第二类看方向；格林公式把线积分变面积分。' },
  { id: 'calc.multiint.surface', subject: 'calculus', name: '曲面积分与三大公式', topic: 'mint', aliases: ['曲面积分', '高斯公式', '斯托克斯', '散度', '旋度', '投影法'], weight: 0.05, summary: '高斯把曲面积分变体积分，斯托克斯把曲线积分变曲面积分。' },
  // ---- 高数 · 级数 ----
  { id: 'calc.series.convergence', subject: 'calculus', name: '数项级数敛散性', topic: 'series', aliases: ['级数', '判别法', '比较判别', '积分判别', '交错级数', '绝对收敛', '收敛圆', '必要条件', '阿贝尔'], weight: 0.06, summary: '正项看比值根值，交错看莱布尼茨。' },
  { id: 'calc.series.power', subject: 'calculus', name: '幂级数与收敛域', topic: 'series', aliases: ['幂级数', '收敛半径', '收敛域', '和函数', '逐项求导', '逐项积分', '常见展开式', '展开成幂级数', '函数的幂级数'], weight: 0.06, summary: '求半径 → 验端点 → 求和函数。' },
  { id: 'calc.series.fourier', subject: 'calculus', name: '傅里叶级数', topic: 'series', aliases: ['傅里叶', '三角函数的级数', '对数函数的级数', '奇数项平方'], weight: 0.03, summary: '周期函数展开成正弦余弦的组合。' },
  // ---- 线代 ----
  { id: 'linear.determinant', subject: 'linear', name: '行列式', topic: 'la_det', aliases: ['行列式', '二阶行列式', '数乘矩阵的行列式', '行列式性质'], weight: 0.06, summary: '行列式把方阵压成一个数，判断可逆与解方程。' },
  { id: 'linear.matrix', subject: 'linear', name: '矩阵运算', topic: 'la_matrix', aliases: ['矩阵', '转置', '矩阵幂', '线性运算'], weight: 0.05, summary: '矩阵乘法不满足交换律；转置要反序。' },
  { id: 'linear.rank', subject: 'linear', name: '逆矩阵与秩', topic: 'la_rank', aliases: ['逆矩阵', '秩', '满秩', '可逆', '初等变换'], weight: 0.05, summary: '满秩 ⇔ 可逆；秩看非零行数。' },
  { id: 'linear.vector', subject: 'linear', name: '向量与线性相关', topic: 'la_vector', aliases: ['线性相关', '线性无关', '向量', '极大无关组', '生成空间', '维数'], weight: 0.05, summary: '线性相关 ⇔ 有向量能由其它向量线性表出。' },
  { id: 'linear.system', subject: 'linear', name: '线性方程组', topic: 'la_system', aliases: ['方程组', '基础解系', '自由变量', '无解', '解'], weight: 0.05, summary: '先用秩判断解的情况，再写通解。' },
  { id: 'linear.eigen', subject: 'linear', name: '特征值与特征向量', topic: 'la_eigen', aliases: ['特征值', '特征向量', '特征多项式', '迹与行列式', '矩阵幂'], weight: 0.06, summary: '特征值看 |A−λE|=0，特征向量解 (A−λE)x=0。' },
  { id: 'linear.diagonal', subject: 'linear', name: '相似与对角化', topic: 'la_diag', aliases: ['相似', '对角化', '实对称', '正交矩阵', '正交'], weight: 0.05, summary: '可对角化看特征向量个数；实对称矩阵必可正交对角化。' },
  { id: 'linear.quadratic', subject: 'linear', name: '二次型', topic: 'la_quadratic', aliases: ['二次型', '正定', '标准形', '规范形', '顺序主子式', '交叉项'], weight: 0.04, summary: '二次型对应对称矩阵；正定看顺序主子式全正。' },
  // ---- 概率 ----
  { id: 'probability.event', subject: 'probability', name: '事件与概率', topic: 'pr_event', aliases: ['事件', '概率加法', '对立事件', '差事件', '并事件', '互斥'], weight: 0.04, summary: '对立事件概率和为 1，互斥不能同时发生。' },
  { id: 'probability.conditional', subject: 'probability', name: '条件概率与独立性', topic: 'pr_condition', aliases: ['条件概率', '乘法公式', '独立事件', '独立变量', '事件独立', '两独立'], weight: 0.05, summary: '条件概率缩小样本空间；独立看 P(AB)=P(A)P(B)。' },
  { id: 'probability.random', subject: 'probability', name: '随机变量与分布函数', topic: 'pr_random', aliases: ['分布函数', '概率密度', '单点概率', '跳跃', '分布函数变换'], weight: 0.05, summary: '分布函数右连续、单调不减；密度积分才给概率。' },
  { id: 'probability.normal', subject: 'probability', name: '常见分布', topic: 'pr_distribution', aliases: ['正态', '泊松', '二项', '均匀分布', '指数分布'], weight: 0.06, summary: '记住各自期望与方差，正态标准化查表。' },
  { id: 'probability.joint', subject: 'probability', name: '二维随机变量', topic: 'pr_joint', aliases: ['联合', '边缘', '独立性', '条件分布', '联合密度'], weight: 0.05, summary: '边缘 = 联合对另一变量积分；独立 ⇔ f(x,y)=f_X(x)f_Y(y)。' },
  { id: 'probability.numeric', subject: 'probability', name: '数字特征', topic: 'pr_numeric', aliases: ['期望', '方差', '协方差', '相关系数', '二阶矩', '方差性质'], weight: 0.06, summary: '期望看平均，方差看波动；相关系数只测线性关系。' },
  { id: 'probability.limit', subject: 'probability', name: '大数定律与中心极限定理', topic: 'pr_limit', aliases: ['中心极限', '大数定律', '切比雪夫', '样本均值方差'], weight: 0.05, summary: '中心极限定理：大量独立和的分布近似正态。' },
  { id: 'probability.sample', subject: 'probability', name: '样本与抽样分布', topic: 'pr_sample', aliases: ['样本', '统计量', '样本方差', '样本均值'], weight: 0.04, summary: '统计量不能含未知参数；样本方差分母是 n−1。' },
  { id: 'probability.estimate', subject: 'probability', name: '参数估计', topic: 'pr_estimate', aliases: ['估计', '无偏', '矩估计', '极大似然'], weight: 0.05, summary: '矩估计令总体矩=样本矩；极大似然取对数求导。' },
  { id: 'probability.test', subject: 'probability', name: '假设检验', topic: 'pr_test', aliases: ['假设检验', '第一类错误', '第二类错误', 'p 值', '双侧'], weight: 0.04, summary: '第一类错误是弃真，第二类错误是存伪。' }
];

function classify(kp, topic) {
  const text = String(kp || '');
  let best = null;
  for (const rule of KP_RULES) {
    if (rule.topic !== topic) continue;
    if (rule.aliases.some(a => text.includes(a) || text === a)) {
      if (!best || rule.aliases.some(a => text.includes(a)) ) { best = rule; if (rule.aliases.includes(text)) break; }
    }
  }
  if (!best) {
    // 兜底：模块级通识知识点
    best = { id: 'calc.' + topic + '.general', subject: topic.startsWith('la_') ? 'linear' : topic.startsWith('pr_') ? 'probability' : 'calculus', name: '综合应用', topic, aliases: [], weight: 0.02, summary: '综合运用该模块的核心方法。' };
  }
  return best;
}

export function buildKpIndex(questions) {
  const map = new Map();
  const items = [];
  const add = (rule, alias) => {
    if (!map.has(rule.id)) { map.set(rule.id, { ...rule, aliases: rule.aliases.slice(), qIds: [] }); }
    return map.get(rule.id);
  };
  for (const q of questions) {
    const rule = classify(q.kp, q.topic);
    const node = add(rule);
    node.qIds.push(q.id);
    if (!node.aliases.includes(q.kp)) node.aliases.push(q.kp);
  }
  for (const node of map.values()) { delete node.qIds; items.push(node); }
  items.sort((a, b) => (a.subject + a.topic + a.id).localeCompare(b.subject + b.topic + b.id));
  return { version: 1, items, rules: map };
}

/** 给题目写入 kpIds（并保留旧 kp 字符串） */
export function attachKpIds(questions, index) {
  const byId = new Map(index.items.map(k => [k.id, k]));
  for (const q of questions) {
    const rule = classify(q.kp, q.topic);
    q.kpIds = [rule.id];
    if (!byId.has(rule.id)) throw new Error(`kpIds 指向未知知识点: ${rule.id}`);
  }
  return questions;
}


/** 知识库章节标题 / 节标题 → 模块 topic（用于没有 topic 字段的节） */
export function inferTopicFromChapter(chTitle) {
  const t = String(chTitle || '');
  const rules = [
    [/极限|连续/, 'limit'], [/一元函数微分|微分学/, 'deriv'], [/一元函数积分|积分学/, 'integral'],
    [/向量代数|空间解析几何/, 'vector'], [/多元函数微分/, 'mdiff'], [/多元函数积分/, 'mint'],
    [/级数/, 'series'], [/微分方程|常微分/, 'ode'], [/行列式/, 'la_det'], [/矩阵/, 'la_matrix'],
    [/逆矩阵|秩/, 'la_rank'], [/线性相关/, 'la_vector'], [/线性方程组/, 'la_system'],
    [/特征值/, 'la_eigen'], [/对角化|相似/, 'la_diag'], [/二次型/, 'la_quadratic'],
    [/事件与概率/, 'pr_event'], [/条件概率/, 'pr_condition'], [/随机变量及分布/, 'pr_random'],
    [/常见离散/, 'pr_distribution'], [/二维随机变量/, 'pr_joint'], [/数字特征/, 'pr_numeric'],
    [/大数定律|中心极限/, 'pr_limit'], [/样本/, 'pr_sample'], [/参数估计/, 'pr_estimate'], [/假设检验/, 'pr_test']
  ];
  for (const [re, topic] of rules) if (re.test(t)) return topic;
  if (/^线代/.test(t)) return 'la_det';
  if (/^概率/.test(t)) return 'pr_event';
  return null;
}

/** 为一节知识库内容推断规范 kpIds：用节标题文本去匹配 KP_RULES 的别名，找不到则返回空数组 */
/** 知识库节标题关键词 → 规范知识点 id（补足别名匹配漏掉的节） */
const KB_SECTION_MAP = [
  [/洛必达/, 'calc.limit.compute'],
  [/无穷大量的阶|无穷大.*增长速度/, 'calc.limit.definition'],
  [/泰勒展开速查|常用泰勒/, 'calc.limit.taylor'],
  [/求导公式与法则/, 'calc.deriv.basic'],
  [/不等式证明与方程根/, 'calc.deriv.monotonic'],
  [/曲率/, 'calc.deriv.tangent'],
  [/双中值/, 'calc.deriv.mvt'],
  [/函数作图|曲线性态/, 'calc.deriv.monotonic'],
  [/第二类换元/, 'calc.integral.substitution'],
  [/有理函数与三角有理/, 'calc.integral.indefinite'],
  [/定积分的定义与性质/, 'calc.integral.definite'],
  [/积分计算总表/, 'calc.integral.indefinite'],
  [/定积分的等式|不等式证明/, 'calc.integral.definite'],
  [/定积分的近似计算/, 'calc.integral.definite'],
  [/华里士/, 'calc.integral.definite'],
  [/曲面与空间曲线/, 'calc.vector.cquadric'],
  [/距离与夹角/, 'calc.vector.plane'],
  [/三大公式/, 'calc.multiint.surface'],
  [/多元函数微分学.*易错|本章题型分布/, 'calc.multi.extrema'],
  [/积分.*易错|计算套路总表/, 'calc.multiint.double'],
  [/常微分方程.*易错|本章易错清单/, 'calc.ode.basic'],
  [/知识框架总图|易错点十条/, 'calc.limit.definition'],
  [/微元法求物理/, 'calc.integral.physical'],
  [/二维随机变量/, 'probability.joint'],
  [/数字特征/, 'probability.numeric'],
  [/函数.*定义域.*性质/, 'calc.limit.compute']
];

export function matchKbSectionKpIds(sectionTitle, chapterTitle, validIds) {
  const topic = inferTopicFromChapter(chapterTitle);
  const text = String(sectionTitle || '');
  const valid = validIds ? new Set(validIds) : null;
  const ok = (id) => !valid || valid.has(id);
  // 1) 先按章节推断出的 topic 在规则里找
  const inTopic = topic ? KP_RULES.filter(r => r.topic === topic) : [];
  for (const r of inTopic) if (ok(r.id) && r.aliases.some(a => text.includes(a) || text === a)) return [r.id];
  // 2) 再全局找（章节名可能没推断出 topic）
  for (const r of KP_RULES) if (ok(r.id) && r.aliases.some(a => text.includes(a) || text === a)) return [r.id];
  // 3) 直接关键词表（补足上面漏掉的节）
  for (const [re, id] of KB_SECTION_MAP) if (re.test(text) && ok(id)) return [id];
  return [];
}
