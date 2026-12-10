# 原始数据缓存

此目录的下载文件不进入 Git。`scripts/data/nyc_hate_crimes.py --download` 从 NYC Open Data 下载完整快照和元数据；统计输出包含 URL、SHA-256、下载时间、字段、缺失率和去重规则。原始记录不导入 incidents，不转换为案件点位。源网站文章仅保存访问状态，不批量镜像全文。
