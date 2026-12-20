async function initWorld() {
  const $ = (s) => document.querySelector("#world " + s);
  const metrics = {
    gdp: [
      "실질 GDP 성장률",
      "#2563eb",
      [0, 1, 2, 3, 5],
      "M3 18 10 11 14 15 22 5 M15 5H22V12",
      "NY.GDP.MKTP.KD.ZG",
    ],
    cpi: [
      "소비자물가 상승률",
      "#e78223",
      [0, 2, 3, 5, 10],
      "M5 19 19 5 M9 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M19 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
      "LONG_CPI",
    ],
    rate: [
      "정책금리",
      "#8953d6",
      [0, 2, 4, 6, 10],
      "M2 9 12 3 22 9Z M5 12V18M12 12V18M19 12V18M2 21H22",
      "CBPOL",
    ],
    jobs: [
      "실업률",
      "#009c88",
      [2, 4, 6, 8, 10],
      "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21V19Q3 14 11 14T19 19V21",
      "SL.UEM.TOTL.ZS",
    ],
  };
  const keys = Object.keys(metrics),
    major = "KR US CN JP IN DE GB FR BR CA AU IT".split(" ");
  const colors = [
    "#f2a286",
    "#d4e6ff",
    "#9dc8ff",
    "#619ff5",
    "#306fdf",
    "#1744a6",
    "#e2e7ee",
  ];
  const dates = {},
    periods = {},
    favorites = new Set();
  let metric = "gdp",
    sortKey = "",
    direction = -1,
    limit = 20,
    chart,
    data,
    shapes,
    flags;
  const dialog = $("dialog");
  $("#dismiss").onclick = () => dialog.close();
  dialog.onclose = () => chart?.destroy();
  $("#export").disabled = true;
  $("#sources").onclick = () => {
    $("#dialog-title").textContent = "데이터 출처와 기준";
    $("#detail").innerHTML =
      "<p>연간 실질 GDP 성장률과 실업률(ILO 모형 추정치)은 세계은행 WDI, 월별 소비자물가 상승률(전년 동월 대비)과 정책금리는 국제결제은행 BIS 자료입니다. 미국 정책금리는 목표 범위의 중간값입니다.</p>" +
      keys
        .map((k) => {
          const [label, , , , id] = metrics[k];
          return (
            '<p><a target="_blank" rel="noopener" href="' +
            (id.includes(".")
              ? "https://data.worldbank.org/indicator/" + id
              : "https://data.bis.org/topics/" + id) +
            '">' +
            label +
            " · " +
            id +
            " ↗</a></p>"
          );
        })
        .join("") +
      "<p>카드와 추세선은 각 시점에 관측된 국가·지역의 단순 중앙값입니다. 유로존 합계는 제외하며 표본 구성은 달라질 수 있습니다. 변화는 직전 연도 또는 월과의 차이입니다.</p><p>각 지표는 기본적으로 연간 140곳, 월간 물가 35곳, 금리 25곳 이상 자료가 있는 가장 최근 기간을 사용합니다. 기간 변경은 선택한 지표에만 적용됩니다. 회색과 — 표시는 자료 없음입니다.</p><p>지도 경계 · Natural Earth (world-atlas) / 국기 · flag-icons</p>";
    dialog.showModal();
  };
  try {
    [data, shapes, flags] = await Promise.all(
      ["series", "map", "flags"].map(async (name) => {
        const response = await fetch("data/world/" + name + ".json", {
          cache: "no-cache",
        });
        if (!response.ok) throw Error(response.status);
        return response.json();
      }),
    );
    for (const c of JSON.parse(localStorage.getItem("world-stars") || "[]"))
      if (data[c]) favorites.add(c);
  } catch (e) {
    if (!data) {
      $("#coverage").innerHTML =
        '데이터를 불러오지 못했습니다. <a href="./">다시 시도</a>';
      return;
    }
  }
  const codes = Object.keys(data);
  const name = (c) => data[c].info[0];
  const flag = (c) =>
    '<i style="background-position:0 -' + flags.indexOf(c) * 18 + 'px"></i>';
  const val = (c, k = metric, t = dates[k]) => data[c]?.[k]?.[t];
  const fmt = (v) => (v == null ? "—" : v.toFixed(2) + "%");
  const label = (t) => t.replace("-", ".");
  const previous = (t) =>
    t.length === 4
      ? String(+t - 1)
      : new Date(Date.UTC(+t.slice(0, 4), +t.slice(5) - 2))
          .toISOString()
          .slice(0, 7);
  const samples = (k, t) =>
    codes
      .filter((c) => c !== "XM")
      .map((c) => val(c, k, t))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
  const median = (a) =>
    a.length
      ? (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2
      : null;
  for (const k of keys) {
    periods[k] = [
      ...new Set(codes.flatMap((c) => Object.keys(data[c][k] || {}))),
    ]
      .sort()
      .reverse();
    dates[k] =
      periods[k].find(
        (t) => samples(k, t).length >= ({ rate: 25, cpi: 35 }[k] || 140),
      ) || periods[k][0];
  }
  $("#coverage").textContent =
    codes.length + "개 국가·지역  ·  지표별 중앙값과 직전 기간 대비 변화";
  function spark(k, color) {
    const a = periods[k]
      .filter((t) => t <= dates[k])
      .slice(0, 16)
      .reverse()
      .map((t) => median(samples(k, t)));
    const low = Math.min(...a),
      range = Math.max(...a) - low || 1;
    const d = a
      .map(
        (v, i) =>
          (i ? "L" : "M") +
          (i * 116) / (a.length - 1 || 1) +
          " " +
          (41 - (37 * (v - low)) / range),
      )
      .join("");
    return `<svg viewBox="-2 0 120 50" aria-hidden="true"><defs><linearGradient id="fade${k}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".24"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d}V50H0Z" fill="url(#fade${k})"/><path d="${d}" stroke="${color}" stroke-width="2.2" fill="none" stroke-linejoin="round"/></svg>`;
  }
  function cards() {
    $("#overview").innerHTML = keys
      .map((k) => {
        const [title, color, , icon] = metrics[k],
          t = dates[k],
          a = samples(k, t),
          m = median(a),
          prev = median(samples(k, previous(t))),
          delta = prev == null || m == null ? null : +(m - prev).toFixed(2);
        return `<button data-key="${k}" aria-pressed="${metric === k}" style="--accent:${color}"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${icon}"/></svg>${title}</span><strong>${fmt(m)}</strong><b style="color:${delta > 0 ? "#c8493a" : delta < 0 ? "#2066ce" : "#64748b"}">${delta == null ? "—" : (delta > 0 ? "▲ " : delta < 0 ? "▼ " : "") + Math.abs(delta).toFixed(2) + "%p"}</b>${spark(k, color)}<small>${label(t)} · ${a.length}개국</small></button>`;
      })
      .join("");
  }
  let zoom = 1,
    x = 0,
    y = 0,
    start;
  const svg = $("#atlas svg"),
    tip = $("#tip");
  function view() {
    x = Math.min(1000 - 1000 / zoom, Math.max(0, x));
    y = Math.min(436 - 436 / zoom, Math.max(0, y));
    svg.setAttribute("viewBox", [x, y, 1000 / zoom, 436 / zoom].join(" "));
  }
  $("#zoom")
    .querySelectorAll("button")
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          const old = zoom;
          zoom = i === 2 ? 1 : Math.min(8, Math.max(1, old * (i ? 0.5 : 2)));
          x += 500 / old - 500 / zoom;
          y += 218 / old - 218 / zoom;
          view();
          svg.style.touchAction = zoom > 1 ? "none" : "pan-y";
        }),
    );
  svg.onpointerdown = (e) => {
    start = [e.clientX, e.clientY, x, y];
  };
  svg.onpointermove = (e) => {
    if (start && e.buttons && zoom > 1) {
      const scale = 1000 / svg.clientWidth / zoom;
      x = start[2] - (e.clientX - start[0]) * scale;
      y = start[3] - (e.clientY - start[1]) * scale;
      view();
      tip.hidden = true;
      return;
    }
    const c = e.target.dataset.code;
    tip.hidden = !c || e.pointerType === "touch";
    if (!tip.hidden) {
      tip.textContent = name(c) + "  " + fmt(val(c));
      tip.style.left =
        Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + "px";
      tip.style.top = e.clientY - 44 + "px";
    }
  };
  svg.onpointerleave = () => {
    tip.hidden = true;
  };
  svg.onclick = (e) => {
    if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
      return;
    if (e.target.dataset.code) openCountry(e.target.dataset.code);
  };
  function map() {
    const [title, , cuts] = metrics[metric];
    $("#map-title").textContent = "세계 " + title;
    $("#period").innerHTML = periods[metric]
      .map(
        (t) =>
          `<option value="${t}" ${t === dates[metric] ? "selected" : ""}>${label(t)}${t.length === 4 ? "년" : ""}</option>`,
      )
      .join("");
    svg.innerHTML = shapes
      .map(([c, path]) => {
        const v = val(c),
          i = v == null ? 6 : cuts.filter((b) => v >= b).length;
        return `<path data-code="${data[c] ? c : ""}" d="${path}" fill="${colors[i]}"/>`;
      })
      .join("");
    $("#legend").innerHTML = [
      cuts[0] + "% 미만",
      ...cuts.slice(1).map((v, i) => cuts[i] + "–" + v + "%"),
      cuts.at(-1) + "% 이상",
      "자료 없음",
    ]
      .map((s, i) => `<span><i style="background:${colors[i]}"></i>${s}</span>`)
      .join("");
  }
  function rank() {
    const g = $("#group").selectedIndex;
    const a = (
      g === 0
        ? major
        : g === 3
          ? [...favorites]
          : codes.filter((c) => c !== "XM")
    )
      .filter((c) => val(c) != null)
      .sort((a, b) => (val(b) - val(a)) * (g === 2 ? -1 : 1))
      .slice(0, 8);
    const max = Math.max(...a.map((c) => Math.abs(val(c))), 0.01);
    $("#ranking").innerHTML =
      a
        .map(
          (c, i) =>
            `<button data-country="${c}"><small>${i + 1}</small>${flag(c)}<span>${name(c)}</span><em><u style="width:${(100 * Math.abs(val(c))) / max}%;background:${val(c) < 0 ? colors[0] : "#548ffa"}"></u></em><b>${fmt(val(c))}</b></button>`,
        )
        .join("") ||
      "<p>표시할 자료가 없습니다. 비교표에서 ★로 관심 국가를 지정하세요.</p>";
  }
  function filtered() {
    const q = $("#find").value.trim().toLowerCase(),
      r = $("#region").value;
    return codes
      .filter(
        (c) =>
          (!r || data[c].info[1] === r) &&
          ($("#only").ariaPressed !== "true" || favorites.has(c)) &&
          [c, name(c), data[c].info[2], data[c].info[4]]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => {
        if (!sortKey)
          return (
            (major.indexOf(a) + 1 || 99) - (major.indexOf(b) + 1 || 99) ||
            name(a).localeCompare(name(b), "ko")
          );
        if (sortKey === "name")
          return direction * name(a).localeCompare(name(b), "ko");
        const av = val(a, sortKey),
          bv = val(b, sortKey);
        return av == null
          ? Number(bv != null)
          : bv == null
            ? -1
            : direction * (av - bv);
      });
  }
  function table() {
    const a = filtered();
    $("#count").textContent = a.length;
    $("thead").innerHTML =
      "<tr>" +
      ["name", ...keys]
        .map(
          (k) =>
            `<th><button data-sort="${k}">${k === "name" ? "국가·지역" : metrics[k][0]} ${sortKey === k ? (direction === 1 ? "↑" : "↓") : "↕"}<small>${dates[k] ? label(dates[k]) : ""}</small></button></th>`,
        )
        .join("") +
      "</tr>";
    $("tbody").innerHTML = a
      .slice(0, limit)
      .map(
        (c) =>
          `<tr><td><button data-star="${c}" aria-label="${name(c)} 관심 국가" aria-pressed="${favorites.has(c)}">${favorites.has(c) ? "★" : "☆"}</button><button data-country="${c}">${flag(c)}${name(c)}</button></td>${keys.map((k) => `<td><button data-country="${c}" data-metric="${k}">${fmt(val(c, k))}</button></td>`).join("")}</tr>`,
      )
      .join("");
    $("#more").hidden = a.length <= limit;
    $("#empty").hidden = a.length !== 0;
  }
  function render() {
    cards();
    map();
    rank();
    table();
  }
  $("#overview").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    metric = b.dataset.key;
    render();
    $("#overview [aria-pressed=true]").focus({ preventScroll: true });
  };
  $("#period").onchange = (e) => {
    dates[metric] = e.target.value;
    render();
  };
  $("#group").onchange = rank;
  $("#find").oninput = $("#region").onchange = () => {
    limit = 20;
    table();
  };
  $("#only").onclick = (e) => {
    e.target.ariaPressed = String(e.target.ariaPressed !== "true");
    table();
  };
  $("#more").onclick = () => {
    limit += 40;
    table();
  };
  $("#workspace").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const { country, star, sort } = b.dataset;
    if (country) openCountry(country, b.dataset.metric);
    if (sort) {
      direction = sortKey === sort ? -direction : sort === "name" ? 1 : -1;
      sortKey = sort;
      table();
    }
    if (star) {
      if (favorites.has(star)) favorites.delete(star);
      else favorites.add(star);
      try {
        localStorage.setItem("world-stars", JSON.stringify([...favorites]));
      } catch {}
      rank();
      table();
    }
  });
  function openCountry(c, k = metric) {
    tip.hidden = true;
    $("#dialog-title").textContent = name(c);
    $("#detail").innerHTML =
      `<div class="w-tools"><select aria-label="추세 지표">${keys.map((m) => `<option value="${m}" ${m === k ? "selected" : ""}>${metrics[m][0]}</option>`).join("")}</select><select aria-label="비교 국가"><option value="">국가 추가 비교</option>${codes
        .filter((v) => v !== c)
        .sort((a, b) => name(a).localeCompare(name(b), "ko"))
        .map((v) => `<option value="${v}">${name(v)}</option>`)
        .join(
          "",
        )}</select></div><p></p><div style="height:285px"><canvas></canvas></div>${["US", "KR"].includes(c) ? '<a href="?tab=' + c + '">상세 대시보드 열기 ↗</a>' : ""}`;
    dialog.showModal();
    const [indicator, other] = $("#detail").querySelectorAll("select");
    function plot() {
      chart?.destroy();
      const m = indicator.value,
        chosen = [c, other.value].filter(Boolean);
      const labels = periods[m]
        .filter((t) => t <= dates[m])
        .slice(0, dates[m].length === 4 ? 20 : 60)
        .reverse();
      $("#detail p").textContent =
        label(dates[m]) +
        " · " +
        chosen.map((v) => name(v) + " " + fmt(val(v, m))).join(" / ");
      chart = new Chart($("#detail canvas"), {
        type: "line",
        data: {
          labels,
          datasets: chosen.map((v, i) => ({
            label: name(v),
            borderColor: i ? "#ef8c32" : "#2364df",
            data: labels.map((t) => val(v, m, t) ?? null),
            pointRadius: 2,
            borderWidth: 2,
          })),
        },
        options: {
          animation: false,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          scales: {
            y: { ticks: { callback: (v) => v + "%" } },
            x: { ticks: { maxTicksLimit: 6 } },
          },
        },
      });
    }
    indicator.onchange = other.onchange = plot;
    plot();
  }
  $("#export").disabled = false;
  $("#export").onclick = () => {
    const rows = [
      ["국가", "ISO", ...keys.map((k) => metrics[k][0] + " (%) " + dates[k])],
      ...filtered().map((c) => [name(c), c, ...keys.map((k) => val(c, k))]),
    ];
    const blob = new Blob(
      ["\ufeff" + rows.map((row) => row.join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "world.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $("#workspace").hidden = false;
  render();
}
