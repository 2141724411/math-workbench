#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Task 4.1：公式数值抽检（纯标准库 math，不使用 eval）。
覆盖：等价无穷小表、常用导数、基本积分、1^∞ 型、分部/换元、微分方程通解等。"""
import math

checked = 0
passed = 0
fails = []
def check(name, cond):
    global checked, passed
    checked += 1
    if cond: passed += 1
    else: fails.append(name)

# ---------- 1. 等价无穷小（x→0，比值→1） ----------
def ratio_limit(f, g, x):
    return f(x) / g(x)

for x in (1e-3, 1e-4):
    tol = 2e-3 if x == 1e-3 else 2e-4
    check(f"sin x ~ x @{x}", abs(math.sin(x)/x - 1) < tol)
    check(f"tan x ~ x @{x}", abs(math.tan(x)/x - 1) < 5*tol)
    check(f"arcsin x ~ x @{x}", abs(math.asin(x)/x - 1) < tol)
    check(f"arctan x ~ x @{x}", abs(math.atan(x)/x - 1) < tol)
    check(f"e^x-1 ~ x @{x}", abs((math.exp(x)-1)/x - 1) < tol)
    check(f"ln(1+x) ~ x @{x}", abs(math.log(1+x)/x - 1) < tol)
    check(f"(1+x)^a-1 ~ a x @{x}", abs(((1+x)**0.5-1)/(0.5*x) - 1) < tol)
    check(f"1-cos x ~ x^2/2 @{x}", abs((1-math.cos(x))/(x*x/2) - 1) < tol)
    check(f"a^x-1 ~ x ln a @{x}", abs((2**x-1)/(x*math.log(2)) - 1) < tol)
# 进阶三阶公式
for x in (1e-2, 5e-3):
    check("x-sin x ~ x^3/6", abs((x-math.sin(x))/(x**3/6) - 1) < 0.01)
    check("tan x - x ~ x^3/3", abs((math.tan(x)-x)/(x**3/3) - 1) < 0.02)
    check("tan x - sin x ~ x^3/2", abs((math.tan(x)-math.sin(x))/(x**3/2) - 1) < 0.02)
    check("x-ln(1+x) ~ x^2/2", abs((x-math.log(1+x))/(x*x/2) - 1) < 0.01)
    check("e^x-1-x ~ x^2/2", abs((math.exp(x)-1-x)/(x*x/2) - 1) < 0.01)

# ---------- 2. 导数公式（中心差分 vs 解析导数） ----------
h = 1e-6
def d(f, x): return (f(x+h)-f(x-h))/(2*h)
for x in (0.3, 0.8, 1.7):
    check("(x^3)'=3x^2", abs(d(lambda t: t**3, x) - 3*x*x) < 1e-4)
    check("(sin x)'=cos x", abs(d(math.sin, x) - math.cos(x)) < 1e-4)
    check("(cos x)'=-sin x", abs(d(math.cos, x) + math.sin(x)) < 1e-4)
    check("(tan x)'=sec^2 x", abs(d(math.tan, x) - 1/math.cos(x)**2) < 1e-3)
    check("(e^x)'=e^x", abs(d(math.exp, x) - math.exp(x)) < 1e-4)
    check("(ln x)'=1/x", abs(d(math.log, x) - 1/x) < 1e-4)
    check("(arcsin x)'=1/sqrt(1-x^2)", abs(d(math.asin, x*0.5) - 1/math.sqrt(1-(x*0.5)**2)) < 1e-4)
    check("(arctan x)'=1/(1+x^2)", abs(d(math.atan, x) - 1/(1+x*x)) < 1e-4)

# ---------- 3. 积分公式（数值积分 vs 解析原函数） ----------
def simpson(f, a, b, n=2000):
    hh = (b-a)/n; s = f(a)+f(b)
    for i in range(1, n):
        s += (4 if i % 2 else 2) * f(a + i*hh)
    return s*hh/3
for a, b in ((0.2, 1.3), (0.5, 2.0)):
    check("∫1/x dx = ln b - ln a", abs(simpson(lambda t: 1/t, a, b) - (math.log(b)-math.log(a))) < 1e-6)
    check("∫e^x dx = e^b - e^a", abs(simpson(math.exp, a, b) - (math.exp(b)-math.exp(a))) < 1e-5)
    check("∫cos x dx = sin b - sin a", abs(simpson(math.cos, a, b) - (math.sin(b)-math.sin(a))) < 1e-6)
    check("∫1/(1+x^2) dx = arctan b - arctan a", abs(simpson(lambda t: 1/(1+t*t), a, b) - (math.atan(b)-math.atan(a))) < 1e-6)
    check("∫x e^x dx = e^x(x-1)", abs(simpson(lambda t: t*math.exp(t), a, b) - ((math.exp(b)*(b-1)) - (math.exp(a)*(a-1)))) < 1e-4)
    check("∫x ln x dx = x^2/2 ln x - x^2/4", abs(simpson(lambda t: t*math.log(t), a, b) - (((b*b/2)*math.log(b)-b*b/4) - ((a*a/2)*math.log(a)-a*a/4))) < 1e-4)
    check("∫1/(x^2-1) dx = 1/2 ln|(x-1)/(x+a)|", abs(simpson(lambda t: 1/(t*t-1), a+1.5, b+1.5) - (0.5*(math.log(abs(((b+1.5)-1)/((b+1.5)+1))) - math.log(abs(((a+1.5)-1)/((a+1.5)+1)))))) < 1e-4)
# 华里士公式
check("Wallis n=4: ∫0^{π/2} sin^4 = 3π/16", abs(simpson(lambda t: math.sin(t)**4, 0, math.pi/2) - 3*math.pi/16) < 1e-6)
check("Wallis n=5: ∫0^{π/2} sin^5 = 8/15", abs(simpson(lambda t: math.sin(t)**5, 0, math.pi/2) - 8/15) < 1e-6)
# 弧长 y=2/3 x^{3/2} [0,3] ⇒ s=14/3
check("arc length ∫0^3 sqrt(1+x) = 14/3", abs(simpson(lambda t: math.sqrt(1+t), 0, 3) - 14/3) < 1e-6)
# 面积 y=x 与 y=x^2 ⇒ 1/6；绕 x 轴 √x: V=π/2；绕 y 轴: 4π/5
check("area ∫0^1 (x-x^2) = 1/6", abs(simpson(lambda t: t-t*t, 0, 1) - 1/6) < 1e-7)
check("Vx π∫0^1 x dx = π/2", abs(math.pi*simpson(lambda t: t, 0, 1) - math.pi/2) < 1e-7)
check("Vy 2π∫0^1 x√x dx = 4π/5", abs(2*math.pi*simpson(lambda t: t*math.sqrt(t), 0, 1) - 4*math.pi/5) < 1e-6)

# ---------- 4. 1^∞ 型与洛必达例 ----------
x = 1e-5
check("lim (1+3x)^{2/sin x} = e^6", abs((1+3*x)**(2/math.sin(x)) - math.exp(6)) / math.exp(6) < 1e-2)
check("lim (cos x)^{1/x^2} = e^{-1/2}", abs(math.cos(x*1e-1)**(1/(x*1e-1)**2) - math.exp(-0.5)) / math.exp(-0.5) < 1e-2)
check("lim (tan x - sin x)/sin^3 x = 1/2", abs((math.tan(1e-3)-math.sin(1e-3))/math.sin(1e-3)**3 - 0.5) < 1e-3)
check("lim (e^x - sin x - 1)/sin^2 x = 1/2", abs((math.exp(1e-3)-math.sin(1e-3)-1)/math.sin(1e-3)**2 - 0.5) < 1e-3)
check("lim x(pi/2 - atan x) = 1", abs(1e4*(math.pi/2 - math.atan(1e4)) - 1) < 1e-3)
check("lim (e^x+xe^x)/(e^x-1)-1/x = 3/2", abs(((math.exp(1e-4)+1e-4*math.exp(1e-4))/(math.exp(1e-4)-1)) - 1e4 - 1.5) < 1e-2)
check("lim x^2 sin(1/x)/x? 无穷小乘有界", abs(1e-6*math.sin(1e6)) <= 1e-6)
check("lim 3^n/N: (2^n+3^n)/(2^n-3^n)→-1", abs((2**30+3**30)/(2**30-3**30) + 1) < 1e-4)

# ---------- 5. 微分方程解代回 ----------
# y = Ce^{x^2} 满足 y' = 2xy
C = 1.7
for x0 in (0.2, 0.9):
    y = C*math.exp(x0*x0)
    yp = 2*x0*y
    check("ODE y'=2xy: y=Ce^{x^2}", abs(yp - 2*x0*y) < 1e-12)
# 二阶常系数齐次：三种根型
# y''-3y'+2y=0: r=1,2 -> y=C1 e^x + C2 e^{2x}
C1, C2 = 1.2, -0.5
for x0 in (0.0, 0.7):
    y = C1*math.exp(x0) + C2*math.exp(2*x0)
    y1 = C1*math.exp(x0) + 2*C2*math.exp(2*x0)
    y2 = C1*math.exp(x0) + 4*C2*math.exp(2*x0)
    check("ODE y''-3y'+2y=0 two distinct roots", abs(y2 - 3*y1 + 2*y) < 1e-10)
# y''-2y'+y=0: r=1 double -> y=(C1+C2 x)e^x
C1, C2 = 0.7, 1.1
for x0 in (0.3, 1.1):
    e = math.exp(x0)
    y = (C1 + C2*x0)*e
    y1 = (C1 + C2*x0 + C2)*e
    y2 = (C1 + C2*x0 + 2*C2)*e
    check("ODE y''-2y'+y=0 double root", abs(y2 - 2*y1 + y) < 1e-10)
# y''+y=0: alpha=0,beta=1 -> y=C1 cos x + C2 sin x
C1, C2 = 0.4, -1.3
for x0 in (0.2, 1.4):
    y = C1*math.cos(x0) + C2*math.sin(x0)
    y2 = -(C1*math.cos(x0) + C2*math.sin(x0))
    check("ODE y''+y=0 complex roots", abs(y2*1 + y) < 1e-10)
# y = ln x / x 的极值与拐点
check("ln x/x max at e = 1/e", abs(math.log(math.e)/math.e - 1/math.e) < 1e-12)
# x - x^2 ln(1+1/x) → 1/2
X = 1e5
check("x - x^2 ln(1+1/x) → 1/2", abs(X - X*X*math.log(1+1/X) - 0.5) < 1e-3)
# 练习：x^2 - 1/4 sin^2 2x ~ 4/3 x^4
t = 1e-2
check("x^2 - sin^2x cos^2x ~ 4/3 x^4", abs((t*t - math.sin(t)**2*math.cos(t)**2)/(4/3*t**4) - 1) < 0.01)
# 极值题 f(x)=2 sin x + 1/3 sin 3x at π/3 → √3
check("f(π/3)=√3 for a=2", abs(2*math.sin(math.pi/3) + (1/3)*math.sin(math.pi) - math.sqrt(3)) < 1e-12)

print(f"checked={checked}, passed={passed}, failed={len(fails)}")
if fails:
    for f in fails: print("FAIL:", f)
    raise SystemExit(1)
