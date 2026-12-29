# LumaFrame

<img src="public/brand/lumaframe-icon.png" alt="LumaFrame Logo" width="100" />

本地运行的照片相框与水印工具。使用 Tauri 2、React、TypeScript 和 Rust，提供黑白灰桌面界面，支持 macOS 和 Windows。

## 下载安装

[最新版本与全部安装包](https://github.com/LonJinUp/LumaFrame/releases/latest) · [构建进度](https://github.com/LonJinUp/LumaFrame/actions/workflows/release.yml)

| 平台 | 下载 |
| --- | --- |
| macOS · Apple Silicon（M 系列） | [DMG 安装包](https://github.com/LonJinUp/LumaFrame/releases/latest/download/LumaFrame-macOS-AppleSilicon.dmg) |
| macOS · Intel | [DMG 安装包](https://github.com/LonJinUp/LumaFrame/releases/latest/download/LumaFrame-macOS-Intel.dmg) |
| Windows 10 / 11 · x64 | [EXE 安装包](https://github.com/LonJinUp/LumaFrame/releases/latest/download/LumaFrame-Windows-x64-Setup.exe) |
| 文件校验 | [SHA256SUMS.txt](https://github.com/LonJinUp/LumaFrame/releases/latest/download/SHA256SUMS.txt) |

下载链接在发布流水线成功后生效。macOS 打开 DMG，将 LumaFrame 拖入「应用程序」；Windows 运行 EXE 安装向导，缺少 WebView2 时按提示安装。当前测试版本未进行 Apple Developer 签名、公证或 Windows 代码签名，可能出现未知开发者提示；仅在确认来源后通过系统安全设置允许运行。

## 当前功能

- **照片导入**：单张、多张、文件夹及子目录；左侧按目录展开、收起；支持拖入照片或文件夹。
- **按需加载**：先登记文件列表，选中时解码原图、读取 EXIF；可见缩略图限并发加载，最多缓存 3 张已解码原图。
- **拍摄信息**：读取相机、镜头、焦距、光圈、快门、ISO、日期；允许手动补充和修改。
- **相框**：画廊、经典、即影、纯粹，支持留白、背景色和参数显示设置。
- **设备相框**：按原图比例将画布左右平分。左侧是原图的高斯模糊背景和 EXIF 参数，右侧完整显示原图。可为当前 EXIF 机型导入真实设备正对屏幕的照片并框选屏幕。预览和导出会把原图放入屏幕，并将机身用于本次会话中同型号的照片。
- **品牌与水印**：相机品牌自动识别或手动选择，支持原色、黑白标识和自定义 PNG / JPEG Logo；文字签名、颜色、透明度。
- **预览**：自适应窗口、滚轮或触控板缩放、拖动平移、双击适应、1:1 原始尺寸。
- **导出**：JPEG / PNG、尺寸和质量设置；按左侧勾选照片或文件夹批量导出 ZIP，也可逐张保存。

拼图功能代码保留，入口暂时隐藏。

## 使用方法

1. 点击「导入照片」或「导入文件夹」。点击缩略图查看预览。
2. 在「相框」「水印」面板调整效果，所有照片使用当前全局样式。
3. 单张处理点击「导出当前照片」。
4. 批量处理先勾选左侧照片或文件夹，然后进入「导出」，选择 ZIP 或逐张保存，点击「批量导出（N 张）」。文件夹勾选包含子目录，支持部分选中、全选和清空；未勾选会提示先在左侧选择。

ZIP 保留目录结构，重名文件自动编号。损坏图片会跳过，压缩包附失败清单。可取消批量处理；当前正在合成的一张结束后响应取消。预览缩放不影响导出构图，原片不变，导出文件不保留原始 EXIF / GPS。

预览聚焦后：`+` / `-` 缩放，`0` 适应窗口，`1` 原始尺寸，方向键平移。

## 限制

- 当前支持 JPEG / PNG，暂不支持 RAW、HEIC、TIFF、HDR 与 ICC 色彩保真。
- 编辑状态仅存在当前会话，退出应用前请导出。
- 图片合成使用 Canvas，受系统 WebView、画布尺寸和内存限制；ZIP 在内存中汇总，超大批次建议分批导出。
- 尺寸设置不放大小图。预览按窗口和像素密度调整，长边最高 8192 像素。
- 安装包构建成功不等于所有平台均经过真实相机文件与系统对话框的人工验收；欢迎通过 [Issues](https://github.com/LonJinUp/LumaFrame/issues) 报告问题。

## 本地开发

需要 Node.js 22+、npm 和 Rust stable。macOS 安装 Xcode Command Line Tools；Windows 安装 Microsoft C++ Build Tools（桌面 C++）和 WebView2。

```sh
git clone https://github.com/LonJinUp/LumaFrame.git
cd LumaFrame
npm ci
npm run desktop
```

仅查看网页界面可运行 `npm run dev`，地址为 `http://127.0.0.1:1420`。网页下载与桌面原生保存对话框行为不同。

```sh
npm run build
npm test
npx playwright install chromium
npx playwright test tests/editor.spec.ts tests/library.spec.ts tests/startup.spec.ts tests/viewport.spec.ts --workers=1
```

隐藏拼图的旧端到端测试暂不纳入发布检查，排版单元测试仍保留。

## 打包与发布

采用 Git Flow：`feature/*` → `develop` 用于日常开发，每次完成修改后提交并同步远程；`master` 保持正式发布状态。只有用户明确批准发布，才从 `release/*` 合入 `master`、推送版本标签并创建正式 Release，随后回合并到 `develop`。修复正式版使用 `hotfix/*`。开发分支推送仅运行检查，不发布安装包。

应用图标、网页图标和界面标识使用用户提供的品牌图片，完整原图位于 `public/brand/lumaframe-original.jpeg`。图标保留完整中心符号，增加留白、透明外边距和圆润底板；macOS 和 Windows 分别生成 ICNS / ICO。使用 `node scripts/generate-brand-icons.mjs` 生成两份平台源图，再通过 `npx tauri icon` 生成安装包图标，详见 `AGENTS.md`。

在对应平台运行：

```sh
# macOS
npm run desktop:build -- --bundles dmg
# Windows
npm run desktop:build -- --bundles nsis
```

产物位于 `src-tauri/target/release/bundle/`。跨架构构建需先通过 `rustup target add <target>` 安装对应目标。

推送 `v*` 标签会触发 GitHub Actions：先运行前端构建、单元与浏览器检查，再分别构建 Apple Silicon、Intel Mac 和 Windows x64 安装包。三个构建全部成功后发布 GitHub Release，附固定文件名和 SHA-256 校验文件。手动触发工作流仅生成可下载的 Actions artifacts，不自动创建 Release。

```sh
git tag v0.1.1
git push origin v0.1.1
```

发布新版本前同步修改 `package.json`、`package-lock.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 和 `src-tauri/tauri.conf.json` 中的版本。

## 素材与许可

品牌标识来自 [HiSeatown/Camera-Logos-SVG](https://github.com/HiSeatown/Camera-Logos-SVG)，固定提交 `a7de97637ba830e9273afde3c31d57e016604035`。SVG 随应用离线打包，上游声明仅限非商业用途，商用需取得品牌所有者授权；本项目未授予任何品牌商标使用权。

完整声明：[素材许可](src/assets/camera-logos/LICENSE.md)，也随应用提供于 `third-party/camera-logos-license.md`。第三方依赖遵循各自许可。应用源码当前未另行授予开源许可证。
