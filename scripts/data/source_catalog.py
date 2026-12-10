"""Render reviewed source metadata into CSV and a readable, traceable inventory."""
import csv,json,pathlib
ROOT=pathlib.Path(__file__).resolve().parents[2]
def run():
    rows=json.loads((ROOT/'data/curated/source_catalog.json').read_text(encoding='utf-8'))
    with (ROOT/'data/source_catalog.csv').open('w',encoding='utf-8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
    lines=['# 数据源调查','', '核实日期：2026-12-09。本文与 `data/source_catalog.csv` 从同一份已审阅目录生成。HTTP 200 的登录页或 JavaScript 空壳不等于数据下载成功。未知字段、许可、覆盖年限明确标为未核实。原始缓存不进入 Git。','', '三套口径独立：历史个案（编辑档案）、官方警方统计、社区行动；社区自报和研究报告另列，不与警方或个案数量相加。','']
    for row in rows:
        lines.extend(['## '+row['dataset_name'],'',f"官方来源：[打开页面]({row['official_url']})",''])
        for key,label in [('system','体系'),('coverage_years','覆盖年份'),('geography','地理范围'),('spatial_precision','空间精度'),('fields_verified','实际字段/内容'),('anti_asian_identification','反亚裔识别'),('update_frequency','更新频率'),('access_method','获取方式'),('download_url','下载地址'),('api_url','API'),('license_restrictions','许可和限制'),('limitations','统计限制'),('access_status','实际访问状态')]:lines.append(f"- **{label}**：{row[key] or '未核实 / 无公开地址'}")
        lines.append('')
    lines.extend(['## NYC 实测结果','', '完整处理结果见 `data/statistics/nyc_quality_report.json`、年度、类型和警区 CSV。投诉 ID 去重，保留原始行数作为对照；不将 record_create_date 解释为发生日期，不创建精确点位。2017 未出现在此快照，早期零散年份不代表完整覆盖；2026 最大月份为 9。','', '## FBI 实测范围','', '已读 [2019 Table 1](https://ucr.fbi.gov/hate-crime/2019/tables/table-1.xls) 的官方网页表格：Bias motivation、Incidents、Offenses、Victims、Known offenders。Anti-Asian 行为 158、205、215、153。保存为独立的 2019 摘录，不能当作 2025 数值。最新 [2025 官方发布](https://www.fbi.gov/news/press-releases/fbi-releases-2025-reported-crimes-in-the-nation-statistics) 的仇恨犯罪人口覆盖率为 95.3%；已下载统计 PDF，但未下载/验证最新逐案原始文件或 API schema。全国总量、趋势匹配子样本、州/机构汇总不可混为同一分母。','', '## 坐标与使用边界','', '候选个案使用 [Census Gazetteer 2025](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html) 的 place 代表点，并四舍五入到 0.01 度，仅用于城市级泛化。政策事件的首府/首都只是制度决策参考点。`data/curated/place_reference.csv` 保留官方地名、GEOID 与原始代表点；这不是案件地址或历史疆界复原。','', '原始文件、文章、图片、叙述再发布的许可并未因为可公开访问而自动成立。没有搬运新闻全文、私人叙述或未授权媒体。',''])
    (ROOT/'docs/data_sources.md').write_text('\n'.join(lines),encoding='utf-8');print(f'Source catalog: {len(rows)} reviewed entries')
if __name__=='__main__':run()
