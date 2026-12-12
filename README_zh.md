# 莨作 · 香云纱

<p align="center">
  <img src="docs/images/xiangyunsha-preview.jpg" alt="莨作 · 香云纱 主界面" width="840" />
</p>

<p align="center">
  <a href="README.md">English README</a> ·
  <a href="RUN_GUIDE.md">运行指南</a>
</p>

一款以香云纱染整技艺为主题的非遗教学游戏。玩家在水墨村落里拜师，沿着采薯莨、浸染、晒莨、河泥过乌和入坊成衣的任务线学习工艺。浸染次数、纹样和其他操作参数会用于师傅反馈、成品生成和评分。

**技术栈**　React、TypeScript、Vite、Three.js、Unity WebGL、FastAPI、Qwen、通义万相、ChromaDB、SQLite

## 玩法与功能

- **村落与工艺任务**　探索村落、和 NPC 对话，按任务体验薯莨浸染、日晒和河泥过乌。选用不同纹样，观察工艺条件对布面成色的影响。
- **AI 师傅**　根据玩家的工艺参数和操作记录给出反馈。后端用规则检查工艺条件，并通过 Qwen 调用工具检索工序、材料和失败案例。公开演示分支还包含随游戏进度触发的事件。
- **作品生成与评分**　通义万相根据工艺参数和纹样生成贴图，评分覆盖工艺、纹样、色彩、文化和进步五个维度。前端可以展示作品和评分，并在浏览器保留成品记录。
- **3D 工坊与成品评审**　Unity WebGL 工坊将操作和参数传给网页。玩家完成制作后，可以在 Three.js 场景查看贴图后的 3D 成品、生成依据和评分。

## 代码版本

| 版本 | 内容 |
| --- | --- |
| `main` | 当前整合版，包含 React 前端、FastAPI 后端、Unity 工坊和 3D 成品评审。下方命令使用此版本。 |
| [`figma_flow_plus`](https://github.com/KevinZou2023/xiangyunsha-workshop/tree/figma_flow_plus) | 早期前后端演示版，包含村落任务、AI 师傅和游戏事件。 |
| [`feature/sample-review-3d`](https://github.com/KevinZou2023/xiangyunsha-workshop/tree/feature/sample-review-3d) | 用于查看 3D 试样评审功能的公开分支。 |

### 工坊与作品流程

在工坊选定纹样、调整工艺参数并完成操作后，Unity WebGL 将操作和结果交给 React 前端。后端根据浸染、晒莨和过乌等参数生成贴图。前端把贴图应用到 3D 布料模型，并在成品评审页显示本轮工艺参数、生成依据和五维评分。

Unity 工程位于 `3d/3dpart/`，浏览器加载 `frontend/public/3d-ui-new/` 中的 WebGL 导出。要重建工坊，请使用 Unity 2022.3.25f1c1，并保持入口文件和 `Build/` 产物来自同一次构建。构建细节见 [WebGL 工坊说明](frontend/public/3d-ui-new/README.md)。

## 启动项目

需要 Git、Git LFS 和 Node.js，推荐 Node.js 22。Git LFS 用于检出 Unity 资源。仅预览前端时，可以先跳过后端配置。师傅对话、生图和评分等接口不可用时，页面可使用示例数据。要实际调用模型，请配置后端和 DashScope。

```bash
git lfs install
git clone https://github.com/KevinZou2023/xiangyunsha-workshop.git
cd xiangyunsha-workshop/frontend
npm ci
npm run dev
```

打开 [http://localhost:5173](http://localhost:5173)。`npm run build` 生成 `frontend/dist`。

### 启动后端

在另一个终端进入仓库根目录。后端需要 Python 3.11，下面用 Conda 创建环境。

```bash
conda create -n feiyi_game python=3.11 -y
conda activate feiyi_game
python -m pip install -e ".[dev]"
cp .env.example .env
```

Windows PowerShell 可以用 `Copy-Item .env.example .env`。首次配置时，在 `.env` 中填入自己的 `DASHSCOPE_API_KEY`，然后初始化知识库并启动服务。

```bash
python scripts/seed_data.py
python -m uvicorn app.main:app --port 8000 --reload
```

Vite 会把 `/api`、`/static` 和 `/health` 代理到 8000 端口。[健康检查](http://localhost:8000/health) · [Swagger API 文档](http://localhost:8000/docs) · [运行指南](RUN_GUIDE.md)

## 主要接口

事件确认、请求参数和响应字段见 Swagger。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| POST | `/api/v1/master/chat` | 师傅对话与工艺反馈 |
| POST | `/api/v1/events/check` | 检查当前操作是否触发游戏事件 |
| POST | `/api/v1/artwork/generate` | 按工艺参数生成作品贴图 |
| POST | `/api/v1/scoring/evaluate` | 按作品和本次工艺参数生成评分 |
| GET | `/api/v1/scoring/{artwork_id}` | 查询五维评分和师傅点评 |
| GET / PUT | `/api/v1/user/{player_id}/state` | 读取和更新玩家状态 |

`frontend/` 包含场景、任务和作品展示。`app/` 包含接口、师傅 Agent、规则和存储逻辑。`data/processed/` 保存结构化工艺资料。`scripts/` 包含知识库初始化和接口验证脚本。
