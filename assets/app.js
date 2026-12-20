/* WoT Clan Vergleich — rendert data/stats.json in die Seite */
(function () {
  "use strict";

  var intFmt = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
  var oneFmt = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var twoFmt = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var pctFmt = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  var MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

  var BANDS = [
    { max: 300, color: "var(--band-0)", label: "sehr schwach" },
    { max: 600, color: "var(--band-1)", label: "schwach" },
    { max: 900, color: "var(--band-2)", label: "unterdurchschnittlich" },
    { max: 1250, color: "var(--band-3)", label: "durchschnittlich" },
    { max: 1600, color: "var(--band-4)", label: "gut" },
    { max: 2000, color: "var(--band-5)", label: "sehr gut" },
    { max: 2450, color: "var(--band-6)", label: "großartig" },
    { max: Infinity, color: "var(--band-7)", label: "überragend" }
  ];

  var METRICS = [
    { key: "wn8", label: "WN8", fmt: fmtInt, prec: 0, better: true },
    { key: "winrate", label: "Winrate", fmt: fmtPct, prec: 2, better: true },
    { key: "battles", label: "Gefechte", fmt: fmtInt, prec: 0, better: false },
    { key: "dpb", label: "Schaden pro Gefecht", fmt: fmtInt, prec: 0, better: true },
    { key: "dapb", label: "Schaden + Assist", fmt: fmtInt, prec: 0, better: true },
    { key: "kpb", label: "Kills pro Gefecht", fmt: fmt2, prec: 2, better: true },
    { key: "kdr", label: "K / D", fmt: fmt2, prec: 2, better: true },
    { key: "survival", label: "Überlebensrate", fmt: fmtPct, prec: 2, better: true },
    { key: "spb", label: "Spots pro Gefecht", fmt: fmt2, prec: 2, better: true },
    { key: "dcpb", label: "Eroberungspunkte", fmt: fmt2, prec: 2, better: true }
  ];

  var DATA = null;
  var currentTab = "lifetime";

  function fmtInt(v) { return intFmt.format(v); }
  function fmt1(v) { return oneFmt.format(v); }
  function fmt2(v) { return twoFmt.format(v); }
  function fmtPct(v) { return pctFmt.format(v) + " %"; }

  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function dateDe(iso) {
    var parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    return parts[2] + "." + parts[1] + "." + parts[0];
  }

  function longDe(iso) {
    var parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    var month = MONTHS[Number(parts[1]) - 1] || parts[1];
    return Number(parts[2]) + ". " + month + " " + parts[0];
  }

  function stampText(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
    var fmt = new Intl.DateTimeFormat("de-DE", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
    return fmt.format(date) + " Uhr";
  }

  function band(wn8) {
    for (var i = 0; i < BANDS.length; i += 1) {
      if (wn8 < BANDS[i].max) return BANDS[i];
    }
    return BANDS[BANDS.length - 1];
  }

  function cardHtml(player, cls) {
    var lt = player.lifetime;
    var b = band(lt.wn8);
    return (
      '<article class="card ' + cls + '">' +
        '<div class="card-top">' +
          '<div>' +
            '<h2 class="player-name">' + esc(player.name) + '</h2>' +
            '<p class="player-meta"><span class="badge ' + esc(player.platform) + '">' + esc(player.platform_label) + '</span>' +
            '<span>dabei seit ' + dateDe(player.since) + '</span></p>' +
          '</div>' +
          '<span class="clan-tag">[' + esc(player.clan) + ']</span>' +
        '</div>' +
        '<div class="wn8-block">' +
          '<span class="wn8-value" style="color:' + b.color + '">' + fmtInt(lt.wn8) + '</span>' +
          '<span class="wn8-label">WN8 · ' + b.label + '</span>' +
        '</div>' +
        '<div class="card-foot">' +
          '<div><span class="k">Winrate</span><strong>' + fmtPct(lt.winrate) + '</strong></div>' +
          '<div><span class="k">Gefechte</span><strong>' + fmtInt(lt.battles) + '</strong></div>' +
          '<div><span class="k">Schaden + Assist</span><strong>' + fmtInt(lt.dapb) + '</strong></div>' +
        '</div>' +
      '</article>'
    );
  }

  function renderCards() {
    var duel = document.getElementById("duel");
    duel.innerHTML =
      cardHtml(DATA.players.walter, "walter") +
      '<div class="vs" aria-hidden="true"><span>VS</span></div>' +
      cardHtml(DATA.players.holgi, "holgi");
  }

  function renderLinks() {
    var walter = document.getElementById("link-walter");
    var holgi = document.getElementById("link-holgi");
    walter.href = DATA.players.walter.profile_url;
    holgi.href = DATA.players.holgi.profile_url;
    walter.textContent = DATA.players.walter.name;
    holgi.textContent = DATA.players.holgi.name;
  }

  function tabMeta(tab) {
    if (tab === "lifetime") {
      return { title: "Lifetime", sub: "seit " + dateDe(DATA.players.walter.since) };
    }
    if (tab === "p30") {
      var p = DATA.players.walter.p30;
      return { title: "30 Tage", sub: "Fenster " + dateDe(p.from) + " bis " + dateDe(p.to) };
    }
    return {
      title: "Letzte Session",
      sub: "Session vom " + longDe(DATA.session.date) + ", endet um 05:00 Uhr"
    };
  }

  function cmpValue(v, prec) {
    var factor = Math.pow(10, prec);
    return Math.round(v * factor) / factor;
  }

  function renderTab(tab) {
    var meta = tabMeta(tab);
    document.getElementById("panel-title").textContent = meta.title;
    document.getElementById("panel-sub").textContent = meta.sub;
    document.getElementById("panel").setAttribute("aria-labelledby", "tab-" + tab);

    var cmp = document.getElementById("cmp");
    var w = DATA.players.walter[tab];
    var h = DATA.players.holgi[tab];

    if ((w.battles || 0) === 0 && (h.battles || 0) === 0) {
      cmp.innerHTML = tab === "last_session"
        ? '<p class="empty">Noch keine Gefechte in dieser Session. Die nächste Session beginnt um 05:00 Uhr.</p>'
        : '<p class="empty">Keine Daten für dieses Zeitfenster.</p>';
      return;
    }

    var html =
      '<div class="cmp-head">' +
        '<span class="who left">' + esc(DATA.players.walter.name) + '</span>' +
        '<span class="mid">Metrik</span>' +
        '<span class="who right">' + esc(DATA.players.holgi.name) + '</span>' +
      '</div>';

    METRICS.forEach(function (metric) {
      var lv = w[metric.key];
      var rv = h[metric.key];
      var hasL = typeof lv === "number";
      var hasR = typeof rv === "number";

      var lWin = false;
      var rWin = false;
      if (metric.better && hasL && hasR) {
        var lc = cmpValue(lv, metric.prec);
        var rc = cmpValue(rv, metric.prec);
        if (lc > rc) lWin = true;
        else if (rc > lc) rWin = true;
      }

      var lText = hasL ? metric.fmt(lv) : "–";
      var rText = hasR ? metric.fmt(rv) : "–";

      var track = "";
      if (hasL && hasR && lv + rv > 0) {
        var share = Math.max(0, Math.min(100, (lv / (lv + rv)) * 100));
        track = '<div class="track" aria-hidden="true">' +
          '<span class="l" style="width:' + share.toFixed(2) + '%"></span>' +
          '<span class="r" style="width:' + (100 - share).toFixed(2) + '%"></span>' +
          '</div>';
      }

      html +=
        '<div class="row">' +
          '<div class="cell left' + (lWin ? " win" : "") + '">' + lText + '</div>' +
          '<div class="lbl">' + metric.label + '</div>' +
          '<div class="cell right' + (rWin ? " win" : "") + '">' + rText + '</div>' +
          track +
        '</div>';
    });

    cmp.innerHTML = html;
  }

  function nameTag(player) {
    return "<strong>" + esc(player.name) + "</strong>";
  }

  function renderVerdict() {
    var W = DATA.players.walter;
    var H = DATA.players.holgi;
    var paragraphs = [];

    /* Lifetime */
    var lw = W.lifetime;
    var lh = H.lifetime;
    var dWn8 = lw.wn8 - lh.wn8;
    if (Math.abs(dWn8) < 1) {
      paragraphs.push(
        "Im Lifetime sind die beiden praktisch gleichauf, " + fmtInt(lw.wn8) + " zu " + fmtInt(lh.wn8) + " WN8."
      );
    } else {
      var lead = dWn8 > 0 ? W : H;
      var other = dWn8 > 0 ? H : W;
      paragraphs.push(
        "Im Lifetime liegt " + nameTag(lead) + " vorn. Der WN8-Vorsprung beträgt <strong>" + fmtInt(Math.abs(dWn8)) +
        "</strong> Punkte (" + fmtInt(lead.lifetime.wn8) + " zu " + fmtInt(other.lifetime.wn8) + "), bei der Winrate <strong>" +
        pctFmt.format(Math.abs(lw.winrate - lh.winrate)) + "</strong> Prozentpunkte, und beim Schaden plus Assist sind es <strong>" +
        fmtInt(Math.abs(lw.dapb - lh.dapb)) + "</strong> pro Gefecht mehr."
      );
    }

    /* 30 Tage */
    var w30 = W.p30;
    var h30 = H.p30;
    if (!w30.battles && !h30.battles) {
      paragraphs.push("In den letzten 30 Tagen hat keiner von euch Gefechte gesammelt.");
    } else {
      var lead30 = w30.wn8 >= h30.wn8 ? W : H;
      var other30 = lead30 === W ? H : W;
      var s = "In den letzten 30 Tagen hat " + nameTag(lead30) + " den besseren WN8, <strong>" +
        fmtInt(lead30.p30.wn8) + "</strong> zu <strong>" + fmtInt(other30.p30.wn8) + "</strong>.";

      var wrLead = w30.winrate > h30.winrate ? W : H;
      var wrOther = wrLead === W ? H : W;
      var svLead = w30.survival > h30.survival ? W : H;
      var svOther = svLead === W ? H : W;

      s += " Die Winrate spricht für " + esc(wrLead.name) + " (" + fmtPct(wrLead.p30.winrate) + " gegen " +
        fmtPct(wrOther.p30.winrate) + "), die Überlebensrate für " + esc(svLead.name) + " (" +
        fmtPct(svLead.p30.survival) + " gegen " + fmtPct(svOther.p30.survival) + ").";

      var daLead = w30.dapb > h30.dapb ? W : H;
      var daOther = daLead === W ? H : W;
      s += " Beim Schaden plus Assist liegt " + esc(daLead.name) + " mit " + fmtInt(daLead.p30.dapb) +
        " zu " + fmtInt(daOther.p30.dapb) + " vorn.";

      if (w30.battles === h30.battles) {
        s += " Die Stichprobe ist bei beiden mit je " + fmtInt(w30.battles) + " Gefechten gleich groß.";
      } else {
        var more = w30.battles > h30.battles ? W : H;
        var fewer = more === W ? H : W;
        s += " Die Stichprobe ist bei " + esc(more.name) + " größer, " + fmtInt(more.p30.battles) +
          " statt " + fmtInt(fewer.p30.battles) + " Gefechte, deshalb ist der Formwert von " +
          esc(more.name) + " etwas belastbarer.";
      }

      if (Math.abs(dWn8) >= 1 && lead30 !== (dWn8 > 0 ? W : H)) {
        s += " Im Lifetime führt noch " + esc((dWn8 > 0 ? W : H).name) + ", das Bild hat sich also gedreht.";
      }
      paragraphs.push(s);
    }

    /* Fazit und Session */
    var ltLeader = dWn8 >= 0 ? W : H;
    var p30Leader = (w30.wn8 || 0) >= (h30.wn8 || 0) ? W : H;
    var f = "Historisch steht " + nameTag(ltLeader) + " vorn";
    if (w30.battles || h30.battles) {
      f += ", in den letzten 30 Tagen " + nameTag(p30Leader);
    }
    f += ".";

    var sw = W.last_session;
    var sh = H.last_session;
    var total = (sw.battles || 0) + (sh.battles || 0);
    if (!total) {
      f += " In der laufenden Session vom " + longDe(DATA.session.date) + " hat noch keiner Gefechte gesammelt.";
    } else {
      f += " Die letzte Session vom " + longDe(DATA.session.date) + " brachte " + fmtInt(sw.battles || 0) +
        " Gefechte für " + esc(W.name) + " und " + fmtInt(sh.battles || 0) + " für " + esc(H.name) + ".";
      if ((sw.battles || 0) > 0 && (sh.battles || 0) > 0 && sw.battles === sh.battles) {
        f += " Es war also eine gemeinsame Sitzung.";
      }
      if (sw.wn8 && sh.wn8) {
        f += " Der Session-WN8 steht bei " + fmtInt(sw.wn8) + " zu " + fmtInt(sh.wn8) + ".";
      }
      if (total < 40) {
        f += " Mit so einer kleinen Zahl ist das eine Momentaufnahme, kein Trend.";
      }
    }
    paragraphs.push(f);

    document.getElementById("verdict").innerHTML = paragraphs.map(function (p) {
      return "<p>" + p + "</p>";
    }).join("");
  }

  function selectTab(button) {
    var buttons = document.querySelectorAll(".tabs button");
    Array.prototype.forEach.call(buttons, function (b) {
      b.setAttribute("aria-selected", b === button ? "true" : "false");
    });
    currentTab = button.getAttribute("data-tab");
    renderTab(currentTab);
  }

  function initTabs() {
    var buttons = document.querySelectorAll(".tabs button");
    Array.prototype.forEach.call(buttons, function (button, index) {
      button.addEventListener("click", function () { selectTab(button); });
      button.addEventListener("keydown", function (event) {
        var dir = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!dir) return;
        event.preventDefault();
        var next = buttons[(index + dir + buttons.length) % buttons.length];
        next.focus();
        selectTab(next);
      });
    });
  }

  function main() {
    initTabs();
    fetch("data/stats.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        DATA = data;
        document.getElementById("stamp").textContent = stampText(data.generated_at);
        renderCards();
        renderLinks();
        renderTab(currentTab);
        renderVerdict();
      })
      .catch(function (error) {
        console.error(error);
        document.getElementById("cmp").innerHTML =
          '<p class="empty">Daten konnten nicht geladen werden. Einfach kurz später neu laden.</p>';
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
