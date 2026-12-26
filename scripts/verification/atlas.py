"""Create an isolated *author project* for navigation stress testing. No reader imports."""
import argparse
import json
from pathlib import Path
import subprocess


def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf8")


def create(path):
    path.mkdir(parents=False, exist_ok=False)
    (path / "lectures").mkdir()
    write(path / "manifest.json", {
        "id": "test.atlas", "protocol": "0.1", "version": "1.0.0",
        "title": "数据观察手册：从城市公园到山地观测站的长周期记录与跨地点对照",
    })
    fields = [
        ("气温", "把每天的最高温和最低温相减，就能比较不同地点的昼夜温差。"),
        ("降水", "把每天量到的降水量相加，得到整个时间段的降水量。"),
        ("风速", "一阵风的峰值不足以代表全天的平均风速。"),
        ("云量", "观察者估计的是当前天空中被云遮住的比例。"),
        ("湿度", "相同地点在不同气温下，相对湿度也可能不同。"),
        ("气压", "比较不同高度的气压记录前，先核对高度基准。"),
        ("日照", "把每个时段的日照时长相加，得到当天日照时数。"),
        ("能见度", "记录还能辨认的最远标志物，注明其距离和方位。"),
    ]
    places = ["城市公园", "河岸", "海边", "林地", "山谷", "草原", "湖心岛", "山地观测站"]
    kinds = ["采样", "单位", "异常值", "缺测", "复核", "汇总"]
    book = {"author": "Lectio 寻址压力测试", "subtitle": "合成观测记录，仅供测试",
            "lectures": [], "concepts": []}
    for i, place in enumerate(places):
        for j, (field, note) in enumerate(fields):
            n = 8*i+j+1
            label = place + "的" + field
            lesson = f"site-{n}"
            title = label
            if n % 10 == 0 or n == 64:
                title += "记录：对比连续七天的观测结果，为什么不能直接忽略变更观测方法前后的差异？"
            terms = [f"series-{n}-{k}" for k in range(6)]
            ids = {"sample": terms[:3], "review": terms[3:]}
            # Same, stable concept at a second teaching location.
            if n > 8:
                ids["review"].append(f"series-{n-8}-5")
            book["lectures"].append({"id": lesson, "title": title, "format": "md", "teaches": ids})
            for k, name in enumerate(kinds):
                c = {"id": terms[k], "title": label+name if k != 3 else "缺测",
                     "definition": f"{place}记录{field}时，{name}环节需要核对原始记录和时间。{note}",
                     "aliases": [f"S{n:02}-{k}", place+field+name]}
                if k:
                    c["requires"] = [terms[k-1]]
                if k > 1:
                    c["partOf"] = [terms[0]]
                if n > 8:
                    c["related"] = [f"series-{n-8}-{k}"]
                if n == 58 and k == 3:
                    c["aliases"].extend(["雨量空白", "漏记雨量"])
                    c["definition"] = "山地观测站没有降水记录，可能是仪器停机。没有读数不能当成降雨量为零，应标记缺测。"
                book["concepts"].append(c)
            extra = ""
            if n > 8:
                extra = f"\n\n将结果与[{places[i-1]}的{field}汇总](#series-{n-8}-5)对照。分别列出有效天数，再判断两地的结果能否直接比较。"
            paragraphs = [f"# 怎样检查{label}数据？", "## sample 原始记录",
                          f"核对[{field}采样](#{terms[0]})时刻和单位。异常值先标注，核对原件后再判断去留。{note}"]
            if n == 49:
                for day in range(1, 101):
                    paragraphs.append(f"**记录 {day}**　某天上午的记录遗漏了单位。请对照仪器读数和观测日志，判断这份记录能否纳入汇总。核对表的页码为 {day+12}。")
            paragraphs += ["## review 缺少记录怎么办？", f"不要把[缺测](#{terms[3]})的观测值当成零。复核时间与原因后，汇总时注明缺了哪几次观测。{extra}"]
            (path / "lectures" / f"{lesson}.md").write_text("\n\n".join(paragraphs)+"\n",encoding="utf8")
    write(path / "book.json", book)
    print(f"{len(book['lectures'])} 节，{len(book['concepts'])} 个概念")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory", type=Path, help="新建隔离测试目录")
    p.add_argument("--cli", required=True, type=Path)
    args = p.parse_args()
    args.directory.mkdir(exist_ok=False)
    source = args.directory / "atlas"
    package = args.directory / "atlas.lectio"
    create(source)
    for command in (["check", source], ["build", source, "-o", package], ["inspect", package]):
        result = subprocess.run([args.cli.resolve(), *command, "--json"], stdout=subprocess.PIPE)
        (args.directory / (command[0]+".json")).write_bytes(result.stdout)
        if result.returncode:
            raise SystemExit(result.stdout.decode()[:1200])
        data = json.loads(result.stdout)
        assert data["ok"] and data["counts"]["lectures"] == 64 and data["counts"]["concepts"] == 384
    print(package)
