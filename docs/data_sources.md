# 数据源调查

核实日期：2026-12-09。本文与 `data/source_catalog.csv` 从同一份已审阅目录生成。HTTP 200 的登录页或 JavaScript 空壳不等于数据下载成功。未知字段、许可、覆盖年限明确标为未核实。原始缓存不进入 Git。

三套口径独立：历史个案（编辑档案）、官方警方统计、社区行动；社区自报和研究报告另列，不与警方或个案数量相加。

## NYPD Hate Crimes

官方来源：[打开页面](https://data.cityofnewyork.us/d/bqiq-cu78)

- **体系**：official_statistics
- **覆盖年份**：Snapshot actual year values: 2015,2016,2018-2026; not complete historical coverage
- **地理范围**：New York City
- **空间精度**：complaint precinct, patrol borough, county; no latitude/longitude
- **实际字段/内容**：full_complaint_id;complaint_year_number;month_number;record_create_date;complaint_precinct_code;patrol_borough_name;county;law_code_category_description;offense_description;pd_code_description;bias_motive_description;offense_category;arrest_date;arrest_id
- **反亚裔识别**：bias_motive_description = ANTI-ASIAN (actual value)
- **更新频率**：Quarterly, per Socrata metadata
- **获取方式**：Unauthenticated Socrata GET; paginated downloader and SHA-256 snapshot
- **下载地址**：https://data.cityofnewyork.us/resource/bqiq-cu78.json?$limit=50000
- **API**：https://data.cityofnewyork.us/resource/bqiq-cu78.json
- **许可和限制**：NYC Open Data terms and source attribution apply; no unrestricted license inferred from metadata. Raw files kept out of Git.
- **统计限制**：Police-recorded classification is not a court finding; duplicate complaint rows; reporting gaps; 2026 only through month 9 in this snapshot; record creation is not necessarily occurrence date
- **实际访问状态**：HTTP 200 metadata and JSON; 4575 rows downloaded

## FBI UCR Hate Crime Statistics / Crime Data Explorer

官方来源：[打开页面](https://cde.ucr.cjis.gov/LATEST/webapp/#/pages/downloads)

- **体系**：official_statistics
- **覆盖年份**：2025 release verified; 2019 Table 1 inspected separately; no complete raw time series downloaded
- **地理范围**：United States; participating law enforcement jurisdictions
- **空间精度**：2019 inspected table is national aggregate; CDE provides jurisdiction-level resources; no incident coordinates verified
- **实际字段/内容**：2019 Table 1: Bias motivation, Incidents, Offenses, Victims, Known offenders. Raw CDE record schema not verified.
- **反亚裔识别**：Anti-Asian row verified in 2019 official table; do not combine it with Anti-NHPI or religion categories
- **更新频率**：Annual releases with later revisions; snapshots vary
- **获取方式**：CDE JavaScript portal; latest PDF downloaded; archive table read through research browser
- **下载地址**：https://cde.ucr.cjis.gov/LATEST/resources/reports/UCR_Summary_of_Reported_Crimes_in_the_Nation_2025.pdf
- **API**：未核实 / 无公开地址
- **许可和限制**：Use official attribution and release dates; item-specific conditions must be reviewed; no bulk raw redistribution in this project
- **统计限制**：Participation and zero-reporting differ by year; national trend subset differs from full totals; 2025 hate-crime population coverage 95.3% per FBI release; raw API not verified
- **实际访问状态**：CDE shell HTTP 200; 2025 PDF HTTP 200; direct 2019 table HTTP 403, research browser readable; catalog JSON endpoint returned 404

## DOJ Hate Crimes Facts and Statistics

官方来源：[打开页面](https://www.justice.gov/hatecrimes/hate-crime-statistics)

- **体系**：official_statistics
- **覆盖年份**：Page currently presents 2024 and 2025 totals
- **地理范围**：United States
- **空间精度**：National summary, not a point dataset
- **实际字段/内容**：Year; Incidents; Offenses; Victims; Known Offenders; single/multiple bias summaries
- **反亚裔识别**：High-level page groups race/ethnicity/ancestry; use FBI detail for Anti-Asian subset
- **更新频率**：Periodic; page updated September 15, 2026
- **获取方式**：HTML tables, linked FBI resources
- **下载地址**：未核实 / 无公开地址
- **API**：未核实 / 无公开地址
- **许可和限制**：Federal summary; retain attribution and distinguish third-party content. No article text mirrored.
- **统计限制**：Same underlying FBI UCR, not an independent dataset to add to FBI totals
- **实际访问状态**：HTTP 200; HTML table verified

## California OpenJustice Hate Crime

官方来源：[打开页面](https://openjustice.doj.ca.gov/exploration/crime-statistics/hate-crime)

- **体系**：official_statistics
- **覆盖年份**：Not verified from a downloaded file in this round
- **地理范围**：California
- **空间精度**：Not verified; do not infer incident-level location
- **实际字段/内容**：Raw schema not inspected; portal shell is not evidence of field names
- **反亚裔识别**：Not verified against actual raw values this round
- **更新频率**：Not verified
- **获取方式**：JavaScript dashboard; linked data portal redirected to login
- **下载地址**：https://data-openjustice.doj.ca.gov/dataset/hate-crime
- **API**：未核实 / 无公开地址
- **许可和限制**：Download/license conditions require follow-up; no access controls bypassed
- **统计限制**：Cannot infer coverage, field schema or access rights from dataset title alone
- **实际访问状态**：Dashboard shell HTTP 200; dataset URL HTTP 200 only after redirect to /user/login; no CSV downloaded

## Stop AAPI Hate reporting center state/county aggregates 2020-2024

官方来源：[打开页面](https://stopaapihate.org/explore-our-data/)

- **体系**：community_reporting
- **覆盖年份**：2020-2024 downloadable aggregates
- **地理范围**：US states and selected counties, with All + online total
- **空间精度**：State/county aggregation; no public report coordinates inspected
- **实际字段/内容**：State; County; Total hate acts; types including verbal harassment, physical injury, business discrimination, threats (24/26 columns in inspected worksheets)
- **反亚裔识别**：AA/PI-focused self-reports; not equivalent to police-defined Anti-Asian hate crimes
- **更新频率**：Periodic; data dictionary dated September 6, 2024
- **获取方式**：Both XLSX files downloaded and first worksheet headers inspected using ZIP/XML; data dictionary PDF
- **下载地址**：https://stopaapihate.org/wp-content/uploads/2025/11/state-level-dataset-2020-2024.xlsx;https://stopaapihate.org/wp-content/uploads/2025/11/county-level-dataset-2020-2024.xlsx
- **API**：未核实 / 无公开地址
- **许可和限制**：Publisher interpretation guidelines and attribution; no open raw-report license assumed. No report narratives or identities imported.
- **统计限制**：Self-selection, awareness and fatigue affect reporting; multiple categories can overlap; never add to police counts or infer prevalence
- **实际访问状态**：HTTP 200 page, dictionary and both XLSX downloads

## Hope Against Hate campaign evaluation

官方来源：[打开页面](https://www.aafederation.org/research/2024-hah-findings/)

- **体系**：community_research
- **覆盖年份**：Program January-December 2023; feedback November 2023-February 2024
- **地理范围**：New York City
- **空间精度**：Program/report-level findings; no individual coordinates
- **实际字段/内容**：Report discusses participant and Community Companion feedback; no public microdata field schema verified
- **反亚裔识别**：Program-specific anti-Asian safety context, not a police bias classification
- **更新频率**：Report-based, not a regular incident feed
- **获取方式**：Research archive and report page
- **下载地址**：未核实 / 无公开地址
- **API**：未核实 / 无公开地址
- **许可和限制**：Publisher copyright; link and summarize, do not mirror report text or private participant data
- **统计限制**：Program evaluation is not a count of all incidents or a representative prevalence estimate
- **实际访问状态**：HTTP 200 research and report pages

## Advancing Justice AAJC / Stand Against Hatred

官方来源：[打开页面](https://www.advancingjustice-aajc.org/anti-asian-hate)

- **体系**：community_reporting
- **覆盖年份**：Platform launched 2017; stories page includes 2024 entries; full coverage not verified
- **地理范围**：United States
- **空间精度**：Voluntary narratives; no public coordinate schema verified
- **实际字段/内容**：Public stories and reporting materials, not a verified downloadable case table
- **反亚裔识别**：Community accounts of anti-Asian hate/harassment; publisher warns stories are not independently verified
- **更新频率**：Ongoing submissions and periodic resources; fixed cadence not verified
- **获取方式**：Official anti-Asian hate page, StandAgainstHatred.org/about, linked PDF
- **下载地址**：https://www.advancingjustice-aajc.org/sites/default/files/2017-11/Stand%20Against%20Hatred%20Website.pdf
- **API**：未核实 / 无公开地址
- **许可和限制**：Consent and verification required before reuse of individual narratives; no bulk import of stories
- **统计限制**：Self-reported incidents include noncriminal harm; not a court-verified or prevalence dataset
- **实际访问状态**：Correct official page and Stand Against Hatred HTTP 200; guessed /stand-against-hatred route returned 404 and is not used

## Densho Encyclopedia and Digital Repository

官方来源：[打开页面](https://encyclopedia.densho.org/Manzanar/)

- **体系**：historical_archive
- **覆盖年份**：Historical article inspected: 1942-1945 Manzanar; holdings vary by item
- **地理范围**：Japanese American history, United States
- **空间精度**：Named historical facilities and item metadata; not modern incident coordinates
- **实际字段/内容**：Manzanar article exposes facility name, administration, opening/closing context, location and references; no bulk API schema verified
- **反亚裔识别**：Historical context requires editorial classification; not a uniform bias code
- **更新频率**：Editorial and item-based
- **获取方式**：Research browser/index article plus NPS corroboration; no bulk repository download
- **下载地址**：未核实 / 无公开地址
- **API**：未核实 / 无公开地址
- **许可和限制**：Item-level rights and attribution review required; do not assume all oral histories/images are freely redistributable
- **统计限制**：Reception-center and WRA dates differ; historical facility records do not equal individual victim incidents
- **实际访问状态**：Research browser/index readable; direct fetch HTTP 403 challenge page

## Library of Congress Today in History / Rock Springs

官方来源：[打开页面](https://www.loc.gov/item/today-in-history/september-02/)

- **体系**：historical_archive
- **覆盖年份**：Historical event 1885; collection/item coverage varies
- **地理范围**：Rock Springs, Wyoming; broader national archive
- **空间精度**：City and archival item context; no victim coordinates
- **实际字段/内容**：Historical event date, narrative and linked archival items; no case-table schema inspected
- **反亚裔识别**：Explicit anti-Chinese historical account, editorially classified separately from modern hate-crime law
- **更新频率**：Editorial archival pages
- **获取方式**：Research search/index text; direct request blocked
- **下载地址**：未核实 / 无公开地址
- **API**：未核实 / 无公开地址
- **许可和限制**：Check item Rights and Access before copying media; retain links and original summaries only
- **统计限制**：One historical page is not an exhaustive violence inventory; item dates can differ from event dates
- **实际访问状态**：Research index readable; direct HTTP 403 challenge page

## National Archives Milestone Documents and Chinese immigration research guide

官方来源：[打开页面](https://www.archives.gov/milestone-documents/chinese-exclusion-act)

- **体系**：historical_archive
- **覆盖年份**：1882 exclusion act; 1942 Executive Order 9066 pages inspected; immigration guide has broader holdings
- **地理范围**：United States; policy enactment in Washington
- **空间精度**：National policies and archival provenance, not localized crime scenes
- **实际字段/内容**：Document title, date, archival citation, transcript, links to original catalog scans
- **反亚裔识别**：Explicit institutional exclusion in source documents; no police bias code
- **更新频率**：Editorial archival updates
- **获取方式**：Official HTML documents and transcripts
- **下载地址**：未核实 / 无公开地址
- **API**：未核实 / 无公开地址
- **许可和限制**：Check rights for each catalog item/third-party material; only links and original summaries retained
- **统计限制**：Policy enactment markers indicate reference locations, not a victim-level or geographically complete count
- **实际访问状态**：HTTP 200 document pages; citations and dates read

## NYC 实测结果

完整处理结果见 `data/statistics/nyc_quality_report.json`、年度、类型和警区 CSV。投诉 ID 去重，保留原始行数作为对照；不将 record_create_date 解释为发生日期，不创建精确点位。2017 未出现在此快照，早期零散年份不代表完整覆盖；2026 最大月份为 9。

## FBI 实测范围

已读 [2019 Table 1](https://ucr.fbi.gov/hate-crime/2019/tables/table-1.xls) 的官方网页表格：Bias motivation、Incidents、Offenses、Victims、Known offenders。Anti-Asian 行为 158、205、215、153。保存为独立的 2019 摘录，不能当作 2025 数值。最新 [2025 官方发布](https://www.fbi.gov/news/press-releases/fbi-releases-2025-reported-crimes-in-the-nation-statistics) 的仇恨犯罪人口覆盖率为 95.3%；已下载统计 PDF，但未下载/验证最新逐案原始文件或 API schema。全国总量、趋势匹配子样本、州/机构汇总不可混为同一分母。

## 坐标与使用边界

候选个案使用 [Census Gazetteer 2025](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html) 的 place 代表点，并四舍五入到 0.01 度，仅用于城市级泛化。政策事件的首府/首都只是制度决策参考点。`data/curated/place_reference.csv` 保留官方地名、GEOID 与原始代表点；这不是案件地址或历史疆界复原。

原始文件、文章、图片、叙述再发布的许可并未因为可公开访问而自动成立。没有搬运新闻全文、私人叙述或未授权媒体。
