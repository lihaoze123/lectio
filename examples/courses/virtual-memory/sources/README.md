# 《虚拟内存》1.2.3 的资料与核算

四节讲义用一个图册阅读器串起按需装入、地址转换、页面置换和内存压力。适合备考 408 时复习请求分页。题目为本册练习，并非历年试题。页表容量和访存用时只在题中给出的单级页表、缓存与计时条件下计算。

## 出处与使用范围

讲义、题面、反馈、计算示例和图示沿用并改写自本工程的《虚拟内存》示例。下表列出核对概念的公开资料。阅读器的出处条目同时保留书名、定位与网址。资料核对日期为 2026 年 12 月 27 日。

| 讲义 | 公开资料 | 核对内容 |
| --- | --- | --- |
| 为什么需要虚拟内存 | Remzi H. Arpaci-Dusseau 与 Andrea C. Arpaci-Dusseau，[Operating Systems: Three Easy Pieces 第 13 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-intro.pdf) §13.3–13.4、[第 22 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf) §22.5 第 8 页 | 进程的地址空间、时间和空间局部性 |
| 为什么需要虚拟内存 | John Bell，[Operating Systems: Virtual Memory](https://www.cs.uic.edu/~jbell/CourseNotes/OperatingSystems/9_VirtualMemory.html) §9.7.1 | 文件映射与按需调入 |
| 请求分页 | [OSTEP 第 18 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf) §18.1–18.3、[第 19 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf) §19.1 | 等长页与页框、页表项、地址拆分及快表查询 |
| 请求分页 | [OSTEP 第 21 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf) §21.2–21.4、[Linux 内核文档](https://docs.kernel.org/admin-guide/mm/concepts.html#anonymous-memory) Anonymous Memory | 存在位、等待调入、更新映射并重试指令，以及初读匿名内存时的全零页 |
| 页面置换 | [OSTEP 第 22 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf) §22.2、§22.3、§22.5、§22.9 | OPT、FIFO、LRU、脏页写回。第 5 页的 Belady’s Anomaly 给出经典访问序列。队列、次数与讲解另行推算 |
| 工作集与抖动 | [John Bell 的课件](https://www.cs.uic.edu/~jbell/CourseNotes/OperatingSystems/9_VirtualMemory.html) §9.6.1–9.6.3、[OSTEP 第 22 章](https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf) §22.11 | 按访问次数滑动窗口、工作集总需求、进程并发度和抖动 |

发布文件只内嵌本册文字、题目和答案、来源信息，以及本地插图 `assets/address.png`（源图见同目录 `address.svg`）。外部教材、课件、网页、第三方插图和字体文件均不随包分发。读讲义、查看插图、推演、作答与核对解析均可离线完成。查阅外部原文需要另行访问来源。分享时注意，包内的答案可读取。

## 复算约定

- 地址、虚拟页号、页框号和偏移从 0 起。页大小为 2 的整数次幂，先按整除与取余拆分，再用二进制高低位交叉核算。例中 8205 是十六进制 200D，换成页框 7 后得到 700D，即 28685。
- 轨迹和缺页标记的步号从 1 起。初始页框为空，首次装入算缺页，命中保持原装入时间，满时淘汰装入时间最早的页。队首写在左端。经典序列下两组在第 11 步都缺页 9 次，末步只有四个页框的一组缺页。两组均置换 6 次。
- 第二组推演将 1、2、3、4 连读三圈。三个页框时每次都缺页，四个页框时只有第一圈缺页。工作集以指定窗口去重，驻留集按实际换入换出更新。
- `tests.json` 核对 19 道普通单选、38 个固定作答分项、11 个生成地址和 48 个轨迹状态。生成题包括起始地址 0、页末 4095、下页页首 4096、讲义中的 8205 和地址范围的末端 131071。
- 综合练习固定四题，日常练习首题答错时，末题换成“命中队首后再缺页”的新情境，首题与变体都考查 `fifo.eviction`。单元测验独立编写七题，使用提交判定，不包含自评或中途换题。
