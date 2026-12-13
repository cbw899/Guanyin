观音赐福 / GUANYIN BLESSINGS — 本地模型导入版 V3

1. 解压整个 ZIP，不要只打开压缩包里的 index.html。
2. 在 Windows 的 Visual Studio Code 中，文件 > 打开文件夹，选中 Guanyin-Web-V3。
3. 在扩展中搜索 Live Server 并安装。右键 index.html > Open with Live Server。
4. 在浏览器右上角 Model settings > Import GLB 选择电脑里的 .glb 文件（不是 ZIP）。模型不会上传网络。
5. Orientation 选择模型轴向（你的原始模型先试 Original Guanyin），Rotate 调正面，Elevation 调俯仰，Surface visibility 调原始网格表面亮度。数值 0 仅粒子，较高数值保留更多表面明暗。Reset view 恢复默认参数。
6. 如果希望每次启动自动加载，把解压出的观音 GLB 复制进 assets 文件夹并重命名为 guanyin.glb；使用 Live Server 打开后刷新即可。手动导入不改变磁盘原模型，刷新后需要重新选择，除非使用此自动加载方法。
7. 点击 Model settings 收起面板，再点击 Begin。借库先选目标（1、2、3），点击 Confirm 后出现独立的白色烟雾，然后规则、掷杯。圣杯概率 2%、1%、0.5%、0.2%。

支持普通未压缩、带法线的 glTF 2.0 二进制三角网格；目前不支持 Draco 或 Meshopt 压缩、骨骼动画与贴图材质。当前观音使用原始顶点和索引在 WebGL2 渲染，红色着色与粒子叠加，不改几何。电脑需要浏览器支持 WebGL2；高面数模型可能卡顿。硬件联动未实机验证。本版浏览器运行测试受环境限制，最终画面及流程需在电脑实际检查。
