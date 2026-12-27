# Windcourt · 3D

第 16 版全屋浏览器。原始 Blender 模型、CAD、现场照片、实物参考和访问密钥均保留在本地。这个私有仓库存放网页端的几何、材质、站位和构建代码。

全屋旋转和室内漫游均用透视相机。平面图单独保留正投影。漫游时视点高 1.58 米，长边视角随屏幕比例在 73° 至 78° 间变化。

- 全屋视图可拖动、缩放，双击房间进入漫游。第一个按钮回到初始视角，第二个按钮切换俯视图。
- 通过右侧箭头切换 15 个视点。室内拖动环顾，点击地面走动。电脑可用 WASD 或方向键，Esc 返回。房门和柜门可直接点击开合。
- 网页模型约 21 MB，包含约 177 万个三角面和 22 张贴图。近处的浴镜会反射房间。核对五金外形、颜色和灯光时，参考本地模型及同机位渲染图。

## 本地查看

使用 Node.js 24。在 web 目录运行 npm ci 后，运行 npm run offline。直接打开 dist/offline/index.html。离线文件内含可读取的模型，留作私用。

## 重新构建

Blender 5.2 的 Python 需要 NumPy 和 Pillow。可用环境变量 BLENDER_PILLOW_PATH 指向匹配的 Python site-packages 目录。后台打开新版模型，运行 export/export.py，生成 export/home.glb。已有压缩模型时可跳过几何导出和导航重算。

```sh
cd web
npm ci
node compress.mjs
node ../nav/generate15.mjs house.glb
node ../nav/test15.mjs
cp ../nav/nav.json .
npm run build
npm run offline
```

## 加密发布

在原工作区保留 web/.key，用 npm run sealed 和 node security.mjs 生成并验证加密版本。首次构建会生成全新的随机密钥。链接片段使用 32 字节密钥的 base64url 编码，密钥改变后需要更新完整链接。每次构建都会重新生成随机 IV 和密文文件名。

公开站点只同步 dist/public/index.html、该文件引用的加密 .bin、NOTICE.txt 及 .nojekyll。为兼容仍缓存旧首页的浏览器，可暂时保留上一版密文。不要推送密钥、完整链接、明文模型或离线页面到公开仓库。持完整链接的人可读取模型，已经取得的副本无法通过换密钥收回。
