# 鹭岛行 · Egret Island — Three.js PBR Cinema

> **轻舟过翠岭，惊起白鹭千**  
> 一款在浏览器中实时运行的 WebGL2 / Three.js 电影级海岛生态与千鸟惊群模拟器。

🌐 **在线体验 Live Demo**：[https://zxt6991-source.github.io/jojo-memory/](https://zxt6991-source.github.io/jojo-memory/)

![Egret Island Preview](./docs/preview.jpg)

---

## ✨ 项目亮点 Features

- **6,500 只 GPU 实例化动态白鹭（Egret Colony）**：近 99% 白鹭如落雪般栖息在山林、草甸与海崖礁石之上；当木舟驶过各座山丘或按下空格鸣笛时，成百上千只白鹭以连锁冲击波惊起，化作白色丝带掠过船头与海面。
- **GPU Stockham Radix-2 FFT 物理海洋（JONSWAP 频谱）**：实时 GPU 快速傅里叶变换海浪、泡沫、平面水面倒影与船头浪花粒子。
- **UE5 Hillaire 物理大气 & 3D 时域重投影体积云**：内置 4 套 2K 实拍海岸 HDRI（PMREM IBL）与四时光影预设——**鎏金落日 / 碧海晴空 / 薄雾晨曦 / 暮色蓝调**。
- **55,000 雨滴水力侵蚀地形 + 激光扫描 PBR 生态**：启动时约 110ms 实时模拟 55K 虚拟雨滴冲刷出 600m × 96m 海岛沟壑，融合 Poly Haven CC0 实景扫描海崖、海岛林木、320 丛野生蕨类与 24,000 株单次 Draw Call 风吹草甸。
- **电影级后处理管线**：硬件 4× MSAA、太阳体积光（God Rays）、Multi-Mip Bloom、AgX 电影色调映射、轻度色散与暗角，支持一键切换 **2.39:1 宽银幕画幅**。
- **零素材纯代码 Web Audio 声景**：实时合成海浪涌动、岛风穿林、群鹭振翅浪潮、远方鹭鸣与 Dmaj9 电影氛围和声。

---

## 🎮 交互与快捷键 Controls

| 操作 / 按键 | 功能说明 |
| :--- | :--- |
| **鼠标拖动** | 船头视角环顾四周 / 自由视角环绕海岛 |
| **鼠标滚轮** | 调节镜头焦距（FOV）/ 自由视角缩放距离 |
| **双击画面** | 重置视角朝向与默认 50mm 电影焦段 |
| `W` / `S` | 调节航速（停船观鹭 / 巡航 / 加速） |
| `Space` | 船头鸣笛，主动惊起附近大片鹭群 |
| `1` ~ `4` | 切换四时光影（鎏金落日 / 碧海晴空 / 薄雾晨曦 / 暮色蓝调） |
| `V` | 切换镜头模式（船头视角 / 电影运镜 / 自由环绕） |
| `C` | 开关 2.39:1 宽银幕电影黑边 |
| `M` | 开关纯代码合成海浪与振翅音效 |
| `R` | 回到起点重新航行 |
| `H` | 隐藏 / 显示界面 HUD（适合录屏截壁纸） |

---

## 🚀 快速开始 Quick Start

> **环境要求**：Node.js 18+，支持 WebGL2 的现代浏览器（推荐 Chrome / Edge / Safari 桌面端）。

```bash
# 1. 克隆仓库
git clone https://github.com/zxt6991-source/jojo-memory.git
cd jojo-memory

# 2. 安装依赖
npm install

# 3. 下载并自动优化 Poly Haven CC0 实景扫描资产（约 190MB，只需运行一次）
npm run setup:assets

# 4. 启动本地开发服务器
npm run dev
```

启动后在浏览器访问 `http://localhost:8765` 即可启航。

### 生产构建 & 部署 GitHub Pages

```bash
# 下载资产并清理运行期不需要的高模原始缓存（减小 dist 体积约 126MB）
npm run setup:assets:ci
npm run build
```

本仓库已内置 [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)。将代码推送至 `main` 分支后，在 GitHub 仓库的 **Settings → Pages → Source** 中选择 **GitHub Actions**，即可自动完成资产拉取、构建并上线在线预览站点。

---

## 🗂️ 项目结构 Project Structure

```text
├── index.html                 # 入口 HTML 与电影感极简 HUD
├── style.css                  # 玻璃拟态 UI 与 2.39:1 电影黑边样式
├── vite.config.js             # Vite 配置（支持相对路径部署）
├── scripts/
│   ├── fetch-assets.mjs       # 自动拉取 Poly Haven CC0 2K HDRI / PBR / glTF 资产
│   └── optimize-scans.mjs     # 离线 UV 保真体素聚类减面与树冠锚点提取器
└── src/
    ├── main.js                # 应用入口、交互绑定与快捷键
    ├── engine.js              # 混合写实渲染主引擎与后处理管线
    ├── fftOcean.js            # GPU Stockham Radix-2 FFT JONSWAP 海洋求解器
    ├── atmosphere.js          # UE5 Hillaire 物理天空 LUT 与 3D 体积云
    ├── terrain.js             # 55K 雨滴水力侵蚀海岛地形生成器
    ├── flock.js               # 6,500 只白鹭栖息、惊群传播与飞行动力学
    ├── forest.js              # 3,100 株混合扫描林木与海崖构建
    ├── grass.js               # 24,000 株 GPU 实例化风吹草甸
    ├── geometry.js            # 程序化白鹭骨架模型与木舟船头
    ├── materials.js           # 地形 / 海洋 / 天空 / 羽毛定制着色器
    ├── assets.js              # CC0 扫描资产与叶片图集加载器
    ├── audio.js               # 纯 Web Audio API 实时海岛声景合成器
    ├── textures.js            # 程序化海面细节法线纹理
    └── math.js                # 噪声、随机与数学工具库
```

---

## 📜 开源协议与致谢 License & Credits

- 源代码采用 [MIT License](./LICENSE) 开源。
- 实景扫描 3D 海崖、林木、2K PBR 纹理与 2K HDRI 均来自 [Poly Haven](https://polyhaven.com/)，遵循 **CC0 1.0 Universal** 公共领域协议。
- 树干程序化生成使用了 [`@dgreenheck/ez-tree`](https://github.com/dgreenheck/ez-tree)，后处理管线基于 [`postprocessing`](https://github.com/pmndrs/postprocessing) 与 [`Three.js`](https://threejs.org/)。
