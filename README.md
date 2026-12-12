# Try it on — 虚拟试穿与穿搭管理工作台

基于 **Python (FastAPI) + SQLite** 的黑白极简风虚拟试穿 Web 操作台。支持管理个人全身照与分类衣柜，一键调用 **Google Gemini（Nano Banana 系列）**、**OpenAI GPT Image 系列** 及任意 **第三方中转站 API** 生成试穿效果图、滑杆对比并收藏搭配配方。

## 核心功能

* **人物与衣橱**：选择一张人物照和任意一件单品即可试穿，不必凑齐一整套。支持拖拽批量上传、最多 2 张人物参考图，以及上装、下装、鞋子、内搭和最多 4 件配饰。
* **严格换装边界 + 自定义微调**：内置「仅替换所选服饰，严格保留人物五官、真实体型、站姿与背景」的系统提示词边界；底部支持自定义微调提示词以及基于当前效果图的**多轮对话微调**。
* **像素级滑杆对比与历史记录**：主展示区支持 `效果图 / 原图 / 滑杆对比` 切换、历史生成缩略条与一键下载。
* **穿搭收藏夹（独立落盘）**：收藏穿搭时自动将成品图独立保存到本地收藏目录，并与人物照、单品配方、提示词绑定存储，删除历史记录不影响收藏，支持一键「加载这套搭配」回到工作台继续微调。
* **生成参数与 API 配置**：在顶部「生成参数」中选择模型、分辨率和画幅，或查看默认提示词。API 设置支持配置密钥、中转站地址、协议和自定义模型。

<img width="1085" height="1450" alt="outfit_a179c0b8" src="https://github.com/user-attachments/assets/235b2f24-01da-4e0f-91bd-6dd369c0f61a" />
<img width="2559" height="1264" alt="008b9ce6-5982-4144-8628-a989fbbd214e" src="https://github.com/user-attachments/assets/97fd87dc-46a3-4d31-96a1-5b4aa5a21728" />

---

## 快速开始

### 方式一：Docker Compose（推荐，免配环境）

```bash
git clone https://github.com/lingyou777/Try-it-on---Virtual-Try-On-Workbench.git
cd Try-it-on---Virtual-Try-On-Workbench
docker compose up -d
```

启动后访问：`http://127.0.0.1:8000`  
所有素材、数据库、收藏图片和网页端保存的 API 设置均持久化在本地 `./data` 目录。

### 方式二：一键启动脚本（本地直接跑，自动建虚拟环境并打开浏览器）

* **Windows**：直接双击 `start.bat`
* **macOS / Linux**：
  ```bash
  chmod +x start.sh
  ./start.sh
  ```

### 方式三：手动 Python 启动

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python run.py --open-browser
```

---

## 配置 API Key 与中转站

服务启动后，打开右上角的 API 设置，填写所用模型对应的配置：

* **Google Gemini**：填写 `GEMINI_API_KEY`，使用中转站时填 `GEMINI_BASE_URL` 并将协议模式切为 `generate_content`（官方 Google AI Studio 默认使用 `interactions`）。
* **OpenAI / 通用中转站**：填写 `OPENAI_API_KEY` 与 `OPENAI_BASE_URL`（如 `https://your-relay.com/v1`）。
* 也可以复制 `.env.example` 为 `.env` 通过环境变量配置；所有密钥仅保存在本地后端（`data/settings.json` 或 `.env`），不会暴露给前端。

---

## 内置模型列表

| 供应商 | 模型 ID | 默认协议 |
| :--- | :--- | :--- |
| **Google Gemini** | `gemini-nano-banana-3`、`gemini-3-pro-image`、`gemini-3-pro-image-preview`、`gemini-nano-banana-2.1`、`gemini-3.1-flash-image`、`gemini-3.1-flash-lite-image` | Gemini (`interactions` / `generate_content`) |
| **OpenAI GPT** | `gpt-image-2.6-sunburst`、`gpt-image-2.6-flare`、`gpt-image-2.5-sunburst`、`gpt-image-2.5-flare` | OpenAI Images (`/v1/images/edits`) |
| **自定义中转模型** | 可在网页「API 与中转站配置」中按需添加任意模型 ID | `gemini` / `openai_images` / `openai_chat` |

---

## 可选：安装高清开源中文字体

为保持仓库轻量，高清开源字体文件默认不打包进 Git（未安装时会自动回退到系统字体）。如需获得最佳黑白印刷质感，可运行脚本一键下载到 `frontend/fonts/`：

```bash
python scripts/fetch_fonts.py
```

脚本会从官方仓库拉取以下遵循 **SIL Open Font License 1.1** 协议的开源字体：
* 正文：[朱雀仿宋（Zhuque Fangsong）](https://github.com/TrionesType/zhuque)
* 标题：[思源宋体（Noto Serif SC）](https://github.com/google/fonts)
* 一级标题：[思源黑体（Noto Sans SC）](https://github.com/google/fonts)
* 二级标题：[霞鹜文楷屏幕阅读版（LXGW WenKai Screen）](https://github.com/lxgw/LxgwWenKai-Screen)

Docker 构建时也可通过 `--build-arg INSTALL_FONTS=true`（或在 `docker-compose.yml` 中设为 `"true"`）自动内置上述字体。

---

## 开发测试

```bash
pytest -v
```

浏览器回归测试是可选项。它在临时目录启动独立工作台，用模拟服务返回测试图片，不调用真实生图接口。未安装 Playwright 时会跳过这组测试。

```bash
python -m pip install playwright
python -m playwright install chromium
python -m pytest tests/test_workbench_ui.py -v
```

也可以设置环境变量 `TRYON_BROWSER=chrome` 使用已安装的 Chrome，省去下载 Chromium 的步骤。

## License

本项目代码基于 [MIT License](LICENSE) 开源。

空衣柜的[人物照](https://images.unsplash.com/photo-1539109136881-3be0616acf4b)与[夹克照](https://images.unsplash.com/photo-1551028719-00167b16eac5)来自 Unsplash，仅作本地界面示例，不作为试穿请求的输入。
