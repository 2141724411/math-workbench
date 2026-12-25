#!/usr/bin/env bash
# 把 dist/ 发布到 gh-pages 分支。
# 规则：保留线上已有的 downloads/（APK 与离线 HTML 下载文件）与 .nojekyll，
#       其余内容整体替换为最新构建产物，避免历史带哈希的旧资源文件无限堆积。
set -euo pipefail

: "${GITHUB_WORKSPACE:?缺少 GITHUB_WORKSPACE}"
: "${GITHUB_REPOSITORY:?缺少 GITHUB_REPOSITORY}"
: "${GITHUB_SHA:?缺少 GITHUB_SHA}"

# 复用 actions/checkout 写入本地仓库的认证头，避免把令牌拼进克隆 URL
AUTH_HEADER="$(git -C "$GITHUB_WORKSPACE" config --get-regexp '^http\..*\.extraheader$' | head -n 1 | cut -d ' ' -f 2- || true)"
if [ -z "$AUTH_HEADER" ]; then
  echo "未找到 checkout 持久化的认证信息，请确认 actions/checkout 使用默认 persist-credentials" >&2
  exit 1
fi
GIT_AUTH=(-c "http.https://github.com/.extraheader=$AUTH_HEADER")

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

git "${GIT_AUTH[@]}" clone --depth 1 --branch gh-pages "https://github.com/${GITHUB_REPOSITORY}.git" "$WORK"
cd "$WORK"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

# 清掉除 downloads/、.nojekyll 与 login-demo.html 外的全部旧文件
# （login-demo.html 是 E时代通行证 OIDC 登录示例页，手工维护，不属于构建产物，须保留）
find . -mindepth 1 -maxdepth 1 ! -name '.git' ! -name 'downloads' ! -name '.nojekyll' ! -name 'login-demo.html' -exec rm -rf {} +

# 拷入最新构建产物
cp -a "${GITHUB_WORKSPACE}/dist/." .
touch .nojekyll

git add -A
if git diff --cached --quiet; then
  echo "gh-pages 内容与线上一致，无需部署"
  exit 0
fi

git commit -m "deploy: ${GITHUB_SHA:0:8} 自动构建部署（${GITHUB_REF_NAME:-manual}）"
git "${GIT_AUTH[@]}" push origin gh-pages
echo "已推送到 gh-pages，GitHub Pages 将自动重新构建上线"
