# 御剑诀 · SwordMudra

> 掐一个剑诀，仙剑随手而动。一款浏览器里的修仙御剑小游戏：山野、古塔、大殿、钟亭，一剑下去都会真的塌。

**御剑诀**改编自 blendi 在 [Patch](https://patch.gg) 上制作的 [**Small Magic**](https://git.patch.gg/blendi/small-magic)（经原作者许可改编）。
原作的山野、法术、物理破坏全部保留；本改编加入了：

- **仙剑**：原作的魔杖换成一柄精钢仙剑：菱形剑身、云头剑格、缠绳剑柄、红色剑穗。剑身中脊的剑光随所施法诀变色。
- **手势御剑**：按 **G** 开启摄像头。左下角出现小窗，实时画出手部关键点。先标定一次，之后仙剑和视角几乎与手同步。
- **中式古建**：原作的英式村落换成一处山中道观：
  - 五层楼阁式宝塔（绿琉璃、斗拱、翼角风铃、金色宝顶）
  - 五开间庑殿顶大殿（黄琉璃、朱漆柱、格扇门窗、正脊鸱吻）
  - 四柱攒尖钟亭与铜钟、石碑、石灯
  - 三间四柱三楼牌坊
  - 一座已坍的配殿与红墙

  每一根柱、每一片瓦都是可以被打碎的物理构件。
- **中文界面**：法诀改名为离火诀、玄冰诀、巽风诀、回春诀、九霄雷诀、吞天诀、龙卷诀、光阴诀、开天剑、移山诀、大日诀、寂灭诀、法天象地。

## 怎么玩

| 操作 | 键鼠 |
| --- | --- |
| 移动 / 看 | WASD / 鼠标 |
| 跳跃 / 冲刺（按住疾奔） | 空格 / Shift |
| 施法（按住蓄力） | 左键 |
| 换法诀 | 1–9 或滚轮 |
| 法诀秘册 | Tab |
| **手势御剑开关** | **G** |
| 重置山野 / 切换视角 / 暂停 | R / V / P |

### 手势御剑

1. 按 **G**，允许浏览器使用摄像头。模型和运行时都在本地，不连外部服务，画面也不会上传。
2. 左下角小窗出现后，把手举到镜头前，在框里慢慢画一圈，约 4 秒完成**标定**。之后随时可点「重新标定」。
3. 手势：
   - **移动手**：仙剑与视角跟着转。手到标定框边缘时会持续转向。
   - **捏合（拇指碰食指）**：施法，捏住即按住。
   - **剑指（食指中指并拢伸直）**：换下一道法诀。

手部识别用 MediaPipe HandLandmarker（GPU 推理，失败时退回 CPU）。每一帧摄像头画面都会推理，再经 One Euro 滤波加一点点预测，所以跟手又不抖。

## 本地运行

```bash
npm install
npm run build      # 输出到 dist/
npm run serve      # http://localhost:5550
```

- 摄像头只能在 `localhost` 或 HTTPS 下使用。
- 建筑的破坏物理需要支持 WebGPU 的浏览器（新版 Chrome / Edge）；不支持时山野照常可玩，只是没有建筑。
- 原作的巫师模型（Mixamo）与录音（Sonniss）不在仓库里，见 [MISSING_ASSETS.md](MISSING_ASSETS.md)；没有它们也能玩自在修行（sandbox）模式。

## 改了哪些文件

| 文件 | 内容 |
| --- | --- |
| `src/staff.js` | 仙剑的造型与精钢着色，剑随手势移动 |
| `src/hand/` | 摄像头手部追踪、手势识别、滤波、标定（`handControl.js`） |
| `src/structures.js` | 中式古建：台基、柱网、抬梁、檩、斗拱、瓦面、翼角、鸱吻、宝顶 |
| `src/ruin.js` | 中式构件的颜色与筒瓦、朱漆、彩画、格扇的着色 |
| `index.html`、`src/main.js`、`src/spells.js` | 小窗、标定、中文界面 |

原作的说明见 [docs/SMALL-MAGIC-README.md](docs/SMALL-MAGIC-README.md)。

## 许可与署名

- 游戏本体是 **Small Magic © blendi / Patch**，以 Patch licence 发布（见 [LICENSE](LICENSE)）。本改编经原作者许可发布；转载或再改编请同样取得原作者许可，并保留署名。
- 第三方部分各自保留其许可，见 [LICENCE-NOTES.md](LICENCE-NOTES.md)：three.js、three-avbd（MIT，Steven Bobyn）、Kevin MacLeod 与 Scott Buckley 的音乐（CC BY 4.0）等。
- 手部识别：[MediaPipe](https://github.com/google-ai-edge/mediapipe)（Apache-2.0），模型 `hand_landmarker.task` 来自 Google。

## 赞赏

如果你喜欢这个项目，欢迎请作者喝杯茶 🍵

<p align="center"><img src="docs/Appreciate.png" alt="赞赏码（微信 / 支付宝）" width="520"></p>
