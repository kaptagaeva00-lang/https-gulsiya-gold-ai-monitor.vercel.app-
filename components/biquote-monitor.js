"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const TFS = ["MN1","W1","D1","H4","H1","M30","M15","M5","M3","M2","M1"];
const TABS = [
  ["overview","Обзор"],["mode","Режим рынка"],["stochastic","Stochastic 5,3,3"],
  ["structure","Структура"],["levels","Уровни"],["fundamental","Фундаментальный анализ"],["events","События"],
];
const fmt = (v, digits=2) => v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? "—" : Number(v).toLocaleString("en-US",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const dateTime = (v) => v ? new Date(v).toLocaleString("ru-RU",{timeZone:"Asia/Bishkek"}) : "—";
const last = (a) => Array.isArray(a) && a.length ? a[a.length-1] : null;
function Panel({title,children}) { return <section className="panel"><h2>{title}</h2>{children}</section>; }
function Metric({label,value}) { return <div className="metric"><span className="muted">{label}</span><b>{value}</b></div>; }

function CandleChart({bars=[]}) {
  const data = bars.slice(-70);
  if (!data.length) return <div className="fund-empty">Нет свечей для графика</div>;
  const min = Math.min(...data.map(x=>x.low)), max = Math.max(...data.map(x=>x.high));
  const range = Math.max(max-min,0.00001), w=900, h=260, step=w/data.length;
  return <div className="chart-wrap"><svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="График закрытых свече���q�^