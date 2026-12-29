import { useState, useEffect, useRef } from "react";
import {
  Sun, Moon, CloudSun, CheckCircle2, Circle, Plus, Trash2, Wallet,
  Target, ListChecks, Bell, TrendingUp, TrendingDown, X, PiggyBank,
  Flame, Sparkles, Heart, Loader2, Clock, BellRing,
  Mic, NotebookPen, History, CalendarClock, Send, Lightbulb, PenTool, RefreshCw,
  Timer, Inbox, Play, Pause, Angry, Frown, Meh, Smile, Laugh, UserRound, AlertTriangle
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, CartesianGrid
} from "recharts";
import {
  isGoogleConnected, wasGoogleConnected, connectGoogle, disconnectGoogle, subscribeGoogle,
  getClientId, hasLocalClientId, setClientId, gcalAccount, gcalInsert, gcalDelete,
} from "./gcal.js";
import { CADENCE_TEXT, latestSlot, showNativeAlert } from "./alerts.js";

const COLORS = {
  bg: "#EDE6DA",
  card: "#F8F4EA",
  cardAlt: "#FBF8F1",
  ink: "#3A3226",
  inkSoft: "#7A6E5B",
  line: "#DCD3C1",
  sage: "#7C8B6F",
  sageDark: "#5C6B50",
  sageBg: "#E3E7DA",
  rose: "#C97B84",
  roseDark: "#A85560",
  roseBg: "#F3DEE0",
  butter: "#E0A93A",
  butterDark: "#B8841E",
  butterBg: "#F5E7C7",
  danger: "#B6533F",
  dangerBg: "#F0DAD3",
};

const todayISO = () => new Date().toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fmtBRL = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

const PRIORITIES = {
  alta: { label: "Alta", color: COLORS.danger, bg: COLORS.dangerBg },
  media: { label: "Média", color: COLORS.butterDark, bg: COLORS.butterBg },
  baixa: { label: "Baixa", color: COLORS.sageDark, bg: COLORS.sageBg },
};

function Sticky({ children, tone = "rose", rotate = 0, style, ...rest }) {
  const tones = {
    rose: { bg: COLORS.roseBg, border: COLORS.rose },
    butter: { bg: COLORS.butterBg, border: COLORS.butter },
    sage: { bg: COLORS.sageBg, border: COLORS.sage },
  };
  const t = tones[tone];
  return (
    <div
      style={{
        background: t.bg,
        border: `1px solid ${t.border}55`,
        borderLeft: `4px solid ${t.border}`,
        transform: `rotate(${rotate}deg)`,
        boxShadow: "0 3px 10px rgba(58,50,38,0.08)",
        ...style,
      }}
      className="rounded-lg px-4 py-3"
      {...rest}
    >
      {children}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <p style={{ color: COLORS.inkSoft }} className="text-sm italic py-6 text-center">
      {text}
    </p>
  );
}

function SectionCard({ children }) {
  return (
    <div
      style={{ background: COLORS.card, border: `1px solid ${COLORS.line}` }}
      className="rounded-2xl p-5 sm:p-6 shadow-sm"
    >
      {children}
    </div>
  );
}

function TextInput(props) {
  return (
    <input
      {...props}
      style={{
        background: COLORS.cardAlt,
        border: `1px solid ${COLORS.line}`,
        color: COLORS.ink,
      }}
      className="rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 w-full"
      onFocus={(e) => (e.target.style.boxShadow = `0 0 0 2px ${COLORS.sage}55`)}
      onBlur={(e) => (e.target.style.boxShadow = "none")}
    />
  );
}

function IconBtn({ onClick, children, title, danger }) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{ color: danger ? COLORS.danger : COLORS.inkSoft }}
      className="p-1.5 rounded-md hover:bg-black/5 transition"
    >
      {children}
    </button>
  );
}

// Bronca de mãe: o aviso de tarefa vai ficando mais firme a cada vez que é ignorado.
// O último nível oferece o Foco.
const NAG_MESSAGES = [
  "Ei, você esqueceu disso. Precisa fazer urgente.",
  "Caralho, essa tarefa ainda tá aqui!",
  "Para de enrolar e faz essa porra agora, antes que dê merda.",
  "Eu sei que você consegue. Faz só 10 minutos comigo.",
];

const MOOD_LEVELS = [
  { v: 1, label: "Muito mal", color: "#B6533F", Icon: Angry },
  { v: 2, label: "Mal", color: "#C97B84", Icon: Frown },
  { v: 3, label: "Mais ou menos", color: "#E0A93A", Icon: Meh },
  { v: 4, label: "Bem", color: "#7C8B6F", Icon: Smile },
  { v: 5, label: "Muito bem", color: "#4A5840", Icon: Laugh },
];
const MOOD_HOUR = 14; // pergunta do meio do dia

const DEFAULT_WEATHER = { city: null, lat: null, lon: null, threshold: 15, cache: null, lastColdAlert: null };

const DEFAULT_BUDGET = { monthlyLimit: null, entries: [], categories: ["Comida", "Festa", "Drogas", "Mimos"] };

const buildContext = (d) => {
  const pending = (d.tasks || []).filter((t) => !t.done).length;
  const goalsList = (d.goals || []).map((g) => g.text).join(", ");
  return `Tarefas pendentes: ${pending}. Metas atuais: ${goalsList || "nenhuma cadastrada"}.`;
};

const toISO = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const y = x.getFullYear(), m = String(x.getMonth() + 1).padStart(2, "0"), day = String(x.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const getSunday = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return x; };
const dateRangeISO = (startOffset, endOffset) => {
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const arr = [];
  for (let i = startOffset; i <= endOffset; i++) arr.push(toISO(addDays(base, i)));
  return arr;
};
const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const buildCalendarItems = (d, { routines = true, tasks = true, goals = true } = {}) => {
  const items = [];
  if (routines) {
    dateRangeISO(-45, 45).forEach((iso) => {
      const weekday = new Date(iso + "T00:00:00").getDay();
      (d.routines || []).forEach((r) => {
        const days = r.days && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
        if (days.includes(weekday)) {
          items.push({ date: iso, label: r.time ? `${r.time} · ${r.text}` : r.text, color: COLORS.sage, type: "Rotina" });
        }
      });
    });
  }
  if (tasks) {
    (d.tasks || []).forEach((t) => {
      const date = t.dueDate || (t.createdAt ? toISO(new Date(t.createdAt)) : null);
      if (date) items.push({ date, label: `${t.done ? "✓ " : ""}${t.text}`, color: COLORS.rose, type: "Tarefa" });
    });
  }
  if (goals) {
    (d.goals || []).forEach((g) => {
      if (g.deadline) items.push({ date: g.deadline, label: g.text, color: COLORS.butter, type: "Meta" });
    });
  }
  return items;
};

function CalendarView({ items, defaultMode = "week" }) {
  const [mode, setMode] = useState(defaultMode);
  const [anchor, setAnchor] = useState(new Date());
  const [selected, setSelected] = useState(toISO(new Date()));

  const itemsByDate = {};
  items.forEach((it) => {
    if (!it.date) return;
    if (!itemsByDate[it.date]) itemsByDate[it.date] = [];
    itemsByDate[it.date].push(it);
  });

  const todayIso = toISO(new Date());

  const navigate = (dir) => {
    setAnchor((prev) => {
      const next = new Date(prev);
      if (mode === "week") next.setDate(next.getDate() + dir * 7);
      else next.setMonth(next.getMonth() + dir);
      return next;
    });
  };

  let days = [];
  if (mode === "week") {
    const sunday = getSunday(anchor);
    days = Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
  } else {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const gridStart = getSunday(first);
    days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  }

  const label = mode === "week"
    ? `${days[0].toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} – ${days[6].toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}`
    : anchor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <div>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} style={{ border: `1px solid ${COLORS.line}` }} className="w-7 h-7 rounded-md text-sm">‹</button>
          <p className="text-sm font-medium capitalize" style={{ color: COLORS.ink }}>{label}</p>
          <button onClick={() => navigate(1)} style={{ border: `1px solid ${COLORS.line}` }} className="w-7 h-7 rounded-md text-sm">›</button>
        </div>
        <div className="flex gap-1">
          {["week", "month"].map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              style={{
                background: mode === m ? COLORS.ink : "transparent",
                color: mode === m ? COLORS.card : COLORS.inkSoft,
                border: `1px solid ${mode === m ? COLORS.ink : COLORS.line}`,
              }}
              className="text-xs px-2.5 py-1 rounded-full"
            >
              {m === "week" ? "Semana" : "Mês"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAY_LABELS.map((w) => (
          <p key={w} className="text-[10px] text-center font-medium" style={{ color: COLORS.inkSoft }}>{w}</p>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const iso = toISO(d);
          const inMonth = mode === "week" || d.getMonth() === anchor.getMonth();
          const dayItems = itemsByDate[iso] || [];
          const isToday = iso === todayIso;
          const isSelected = iso === selected;
          return (
            <button
              key={iso}
              onClick={() => setSelected(iso)}
              style={{
                background: isSelected ? COLORS.sageBg : COLORS.cardAlt,
                border: `1px solid ${isToday ? COLORS.sage : COLORS.line}`,
                opacity: inMonth ? 1 : 0.35,
              }}
              className={`rounded-lg p-1 ${mode === "week" ? "h-16" : "h-11"} flex flex-col items-center justify-start`}
            >
              <span className="text-xs" style={{ color: isToday ? COLORS.sageDark : COLORS.ink, fontWeight: isToday ? 700 : 400 }}>{d.getDate()}</span>
              <div className="flex gap-0.5 mt-1 flex-wrap justify-center">
                {dayItems.slice(0, 3).map((it, idx) => (
                  <span key={idx} style={{ background: it.color, width: 5, height: 5, borderRadius: "50%" }} />
                ))}
                {dayItems.length > 3 && <span className="text-[9px]" style={{ color: COLORS.inkSoft }}>+{dayItems.length - 3}</span>}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        <p className="text-xs font-medium mb-1.5" style={{ color: COLORS.inkSoft }}>
          {new Date(selected + "T00:00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
        </p>
        <div className="flex flex-col gap-1">
          {(itemsByDate[selected] || []).length === 0 && (
            <p className="text-xs italic" style={{ color: COLORS.inkSoft }}>Nada marcado nesse dia.</p>
          )}
          {(itemsByDate[selected] || []).map((it, idx) => (
            <div key={idx} className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-md" style={{ background: COLORS.cardAlt }}>
              <span style={{ background: it.color, width: 6, height: 6, borderRadius: "50%", flexShrink: 0 }} />
              <span style={{ color: COLORS.ink }}>{it.label}</span>
              <span className="ml-auto text-[10px] shrink-0" style={{ color: COLORS.inkSoft }}>{it.type}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

async function callZeloReflection(userText, contextStr) {
  const system = `Você é o Zelo, uma presença de apoio dentro do app pessoal do usuário — acolhedor, honesto e caloroso, como um amigo presente, mas sem fingir ser terapeuta. Use este contexto só quando for realmente útil, sem forçar: ${contextStr}
Regras: não dê diagnóstico; não substitua terapia ou ajuda médica; se o usuário mencionar risco de se machucar, pensamentos suicidas ou perigo imediato, deixe o tom leve de lado e, com cuidado, inclua a sugestão de ligar para o CVV (188, gratuito, 24h) ou para o 192 em emergência, e incentive buscar alguém de confiança agora. Responda em português do Brasil, em no máximo 2 parágrafos curtos.`;
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system,
      messages: [{ role: "user", content: userText }],
    }),
  });
  const json = await response.json();
  return (json.content || []).map((b) => b.text || "").join("").trim();
}

export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("rotina");
  const [name, setName] = useState("");
  const [nowTick, setNowTick] = useState(Date.now());
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const loaded = useRef(false);
  const [alertQueue, setAlertQueue] = useState([]);
  const [gConnected, setGConnected] = useState(isGoogleConnected());
  const doneParamHandled = useRef(false);
  const captureParamHandled = useRef(false);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const weatherBusyRef = useRef(false);
  const [focus, setFocus] = useState(null); // { id, text } ou { id: null, text: "" } para foco livre
  const [captureAuto, setCaptureAuto] = useState(false);

  // Conclui uma tarefa/rotina/dose de remédio vinda de um alerta (botão "Feito" / "Tomei")
  const completeItem = (kind, id) => {
    setData((prev) => {
      if (!prev) return prev;
      const c = structuredClone(prev);
      if (kind === "task") {
        const t = c.tasks.find((x) => x.id === id);
        if (t) { t.done = true; t.lastAlertSlot = Date.now(); }
      } else if (kind === "med") {
        const [medId, time] = id.split("|");
        const m = (c.meds || []).find((x) => x.id === medId);
        if (m && time) {
          const iso = todayISO();
          if (!m.taken) m.taken = {};
          const list = m.taken[iso] || [];
          if (!list.includes(time)) m.taken[iso] = [...list, time];
        }
      } else if (kind === "routine") {
        const r = c.routines.find((x) => x.id === id);
        const iso = todayISO();
        if (r && !r.completedDates.includes(iso)) r.completedDates.push(iso);
      }
      return c;
    });
    setAlertQueue((q) => q.filter((a) => !(a.kind === kind && a.id === id)));
  };
  const dismissAlert = (kind, id) => setAlertQueue((q) => q.filter((a) => !(a.kind === kind && a.id === id)));

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get("zelo-data");
        const defaults = { routines: [], tasks: [], budget: DEFAULT_BUDGET, goals: [], userName: "", allergies: [], notes: [], meds: [], weather: DEFAULT_WEATHER, inbox: [], moods: {}, moodAskedDate: null };
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          // Reuniões/eventos do Google Agenda não são mais trazidos pro Zelo
          delete parsed.externalEvents;
          delete parsed.externalEventsSyncedAt;
          setData({ ...defaults, ...parsed, budget: { ...DEFAULT_BUDGET, ...(parsed.budget || {}) }, weather: { ...DEFAULT_WEATHER, ...(parsed.weather || {}) } });
        } else {
          setData(defaults);
        }
      } catch (e) {
        setData({ routines: [], tasks: [], budget: DEFAULT_BUDGET, goals: [], userName: "", allergies: [], notes: [], meds: [], weather: DEFAULT_WEATHER, inbox: [], moods: {}, moodAskedDate: null });
      } finally {
        setLoading(false);
        loaded.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded.current || !data) return;
    (async () => {
      try {
        await window.storage.set("zelo-data", JSON.stringify(data));
      } catch (e) {
        console.error("Falha ao salvar", e);
      }
    })();
  }, [data]);

  // Clima: busca a previsão (Open-Meteo, gratuito) e guarda; atualiza a cada 3h com o app aberto
  const refreshWeather = async (w) => {
    if (!w || w.lat == null || weatherBusyRef.current) return;
    weatherBusyRef.current = true;
    setWeatherBusy(true);
    setWeatherError("");
    try {
      const cache = await fetchWeather(w.lat, w.lon);
      setData((prev) => {
        const c = structuredClone(prev);
        c.weather = { ...DEFAULT_WEATHER, ...(c.weather || {}), cache };
        return c;
      });
    } catch (e) {
      setWeatherError("Não consegui atualizar o clima agora. Confira a internet.");
    } finally {
      weatherBusyRef.current = false;
      setWeatherBusy(false);
    }
  };
  useEffect(() => {
    if (!data || !data.weather || data.weather.lat == null) return;
    const c = data.weather.cache;
    if (!c || Date.now() - c.fetchedAt > WEATHER_TTL) refreshWeather(data.weather);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowTick, !!data, data && data.weather && data.weather.lat]);

  // Tick every minute to refresh "horas atrasada" badges and check hourly reminders
  useEffect(() => {
    const interval = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  // Mantém o estado "Google conectado" em dia (login novo, desconectou, sessão expirou)
  useEffect(() => {
    const sync = () => setGConnected(isGoogleConnected());
    return subscribeGoogle(sync);
  }, []);
  useEffect(() => { setGConnected(isGoogleConnected()); }, [nowTick]);

  // Botão "Concluir" da notificação do sistema (app já aberto em segundo plano)
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handler = (e) => {
      const m = e.data;
      if (m && m.type === "zelo-done") completeItem(m.kind, m.id);
    };
    navigator.serviceWorker.addEventListener("message", handler);
    return () => navigator.serviceWorker.removeEventListener("message", handler);
  }, []);

  // Botão "Concluir" da notificação com o app fechado: o Zelo abre com ?done=tipo:id
  useEffect(() => {
    if (loading || !data || doneParamHandled.current) return;
    doneParamHandled.current = true;
    const param = new URLSearchParams(window.location.search).get("done");
    if (param && param.includes(":")) {
      const [kind, ...rest] = param.split(":");
      completeItem(kind, rest.join(":"));
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [loading, data]);

  // Atalho de captura por voz (o futuro widget abre o Zelo com ?capturar=1)
  useEffect(() => {
    if (loading || !data || captureParamHandled.current) return;
    captureParamHandled.current = true;
    if (new URLSearchParams(window.location.search).get("capturar") === "1") {
      setCaptureAuto(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [loading, data]);

  // Motor de alertas:
  //  - tarefas: baixa 1x/dia, média a cada 4h, alta de hora em hora (até concluir)
  //  - rotinas: na hora marcada e depois de 30 em 30 min (até confirmar "Feito")
  useEffect(() => {
    if (!data) return;
    const now = new Date(nowTick);
    const todayIso = todayISO();
    const fresh = [];
    const taskSlots = {};
    const routineStates = {};
    const medStates = [];
    let coldAlerted = false;
    let moodAsked = false;
    const prioLabel = { baixa: "baixa", media: "média", alta: "alta" };

    data.tasks.forEach((t) => {
      if (t.done) return;
      const slot = latestSlot(t.priority, now);
      if (!slot) return;
      const last = t.lastAlertSlot || t.createdAt || 0;
      if (slot.getTime() > last) {
        const count = (t.alertCount || 0) + 1;
        const level = Math.min(NAG_MESSAGES.length, count);
        taskSlots[t.id] = { slot: slot.getTime(), count };
        fresh.push({
          kind: "task",
          id: t.id,
          title: `Tarefa · prioridade ${prioLabel[t.priority] || "média"}`,
          nag: NAG_MESSAGES[level - 1],
          level,
          body: t.text,
        });
      }
    });

    data.routines.forEach((r) => {
      if (!r.time || r.completedDates.includes(todayIso)) return;
      const scheduledToday = r.days && r.days.length ? r.days.includes(now.getDay()) : true;
      if (!scheduledToday) return;
      const [hh, mm] = r.time.split(":").map(Number);
      const scheduled = new Date(now);
      scheduled.setHours(hh, mm, 0, 0);
      if (nowTick < scheduled.getTime()) return;
      const minutesLate = Math.floor((nowTick - scheduled.getTime()) / 60000);
      const slot = Math.min(4, Math.floor(minutesLate / 30)); // 0 = chegou a hora; 1..4 = cobranças de 30 em 30 min
      const prev = r.notifyState && r.notifyState.date === todayIso ? r.notifyState.count : -1;
      if (slot > prev) {
        routineStates[r.id] = { date: todayIso, count: slot };
        fresh.push({
          kind: "routine",
          id: r.id,
          title: slot === 0 ? "Rotina · está na hora" : "Rotina · já fez?",
          body: `${r.text} (previsto ${r.time})`,
        });
      }
    });

    // Remédios: aviso "coma algo antes" (se for com alimento) e, na hora da dose,
    // cobrança de 30 em 30 min até marcar "Tomei" (no máximo 2h depois do horário).
    (data.meds || []).forEach((m) => {
      (m.times || []).forEach((time) => {
        if (((m.taken || {})[todayIso] || []).includes(time)) return;
        const [hh, mm] = time.split(":").map(Number);
        const at = new Date(now);
        at.setHours(hh, mm, 0, 0);
        const stages = m.notify && m.notify.date === todayIso ? m.notify.stages || {} : {};
        const prev = stages[time] !== undefined ? stages[time] : -2;
        let stage = null;
        if (nowTick >= at.getTime()) {
          const late = Math.floor((nowTick - at.getTime()) / 60000);
          if (late <= 120) stage = Math.min(4, Math.floor(late / 30));
        } else if (m.withFood && m.remindBefore > 0 && nowTick >= at.getTime() - m.remindBefore * 60000) {
          stage = -1;
        }
        if (stage === null || stage <= prev) return;
        medStates.push({ id: m.id, time, stage });
        const key = `${m.id}|${time}`;
        if (stage === -1) {
          const minsLeft = Math.max(1, Math.round((at.getTime() - nowTick) / 60000));
          fresh.push({ kind: "medfood", id: key, title: "Remédio · coma algo antes", body: `${m.name} às ${time}: coma algo agora. Faltam ${minsLeft} min para a dose.` });
        } else {
          fresh.push({ kind: "med", id: key, title: stage === 0 ? "Remédio · hora de tomar" : "Remédio · já tomou?", body: `${m.name} (${time})` });
        }
      });
    });

    // Frio: no máximo um aviso por dia, entre 7h e 21h
    const w = data.weather;
    if (w && w.cache && w.lastColdAlert !== todayIso && now.getHours() >= 7 && now.getHours() <= 21) {
      const cold = coldForecast(w.cache, w.threshold, nowTick);
      if (cold) {
        coldAlerted = true;
        fresh.push({ kind: "cold", id: "cold", title: "Frio chegando", body: cold.text });
      }
    }

    // Pergunta do meio do dia: como você está? (uma vez por dia, a partir das 14h)
    if (now.getHours() >= MOOD_HOUR && now.getHours() <= 21 && !(data.moods || {})[todayIso] && data.moodAskedDate !== todayIso) {
      moodAsked = true;
      const openToday = data.tasks.filter((t) => !t.done && t.dueDate && t.dueDate <= todayIso).length;
      fresh.push({
        kind: "mood",
        id: todayIso,
        title: "Como você está?",
        busy: openToday >= 3,
        body: openToday >= 3
          ? `Você tem ${openToday} tarefas para hoje. Está conseguindo fazer tudo, ou precisa de um momento de foco?`
          : "Me conta como você está se sentindo agora.",
      });
    }

    if (fresh.length === 0) return;

    setData((prev) => {
      const c = structuredClone(prev);
      c.tasks.forEach((t) => {
        if (taskSlots[t.id]) { t.lastAlertSlot = taskSlots[t.id].slot; t.alertCount = taskSlots[t.id].count; }
      });
      c.routines.forEach((r) => { if (routineStates[r.id]) r.notifyState = routineStates[r.id]; });
      if (moodAsked) c.moodAskedDate = todayIso;
      medStates.forEach(({ id, time, stage }) => {
        const m = (c.meds || []).find((x) => x.id === id);
        if (!m) return;
        if (!m.notify || m.notify.date !== todayIso) m.notify = { date: todayIso, stages: {} };
        m.notify.stages[time] = stage;
      });
      if (coldAlerted) c.weather = { ...DEFAULT_WEATHER, ...(c.weather || {}), lastColdAlert: todayIso };
      return c;
    });
    setAlertQueue((q) => [...q.filter((a) => !fresh.some((f) => f.kind === a.kind && f.id === a.id)), ...fresh]);
    fresh.forEach((f) =>
      showNativeAlert({
        title: f.kind === "task" ? f.nag : f.title,
        body: f.body,
        tag: `${f.kind}:${f.id}`,
        data: { kind: f.kind, id: f.id },
        actions:
          f.kind === "mood" ? [{ action: "close", title: "Responder depois" }] :
          INFO_ALERT_KINDS.includes(f.kind) ? [{ action: "close", title: "Entendi" }] : undefined,
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowTick, !!data]);

  // Limpeza (uma vez): as tarefas não vão mais para o Google Agenda.
  // Apaga da Agenda os alertas de tarefa que o Zelo tinha criado antes.
  const calCleanupBusy = useRef(false);
  useEffect(() => {
    if (!data || !gConnected || calCleanupBusy.current) return;
    const pending = data.tasks.filter((t) => t.calAlerts && t.calAlerts.length);
    if (pending.length === 0) return;
    calCleanupBusy.current = true;
    (async () => {
      for (const t of pending) {
        for (const a of t.calAlerts) {
          try { await gcalDelete(a.id); } catch (e) { /* já apagado ou sem acesso */ }
        }
      }
      setData((prev) => {
        const c = structuredClone(prev);
        c.tasks.forEach((t) => { if (pending.some((p) => p.id === t.id)) t.calAlerts = []; });
        return c;
      });
      calCleanupBusy.current = false;
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gConnected, !!data]);

  const requestNotifications = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
    } catch (e) {
      setNotifPermission("unsupported");
    }
  };

  if (loading || !data) {
    return (
      <div
        style={{ background: COLORS.bg, color: COLORS.ink, fontFamily: "Karla, sans-serif" }}
        className="min-h-[500px] w-full flex items-center justify-center rounded-2xl"
      >
        <p className="text-sm" style={{ color: COLORS.inkSoft }}>Preparando tudo pra você...</p>
      </div>
    );
  }

  const today = todayISO();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const GreetIcon = hour < 12 ? Sun : hour < 18 ? CloudSun : Moon;

  // ---- derived reminders ----
  const overdueTasks = data.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today);
  const dueTodayTasks = data.tasks.filter((t) => !t.done && t.dueDate === today);
  const todayWeekday = new Date().getDay();
  const routinesForToday = (r) => {
    const days = r.days && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
    return days.includes(todayWeekday);
  };
  const pendingRoutines = data.routines.filter((r) => routinesForToday(r) && !r.completedDates.includes(today));

  const daysUntil = (dueDateISO) => {
    const due = new Date(dueDateISO + "T00:00:00");
    const now = new Date(today + "T00:00:00");
    return Math.round((due - now) / 86400000);
  };
  const upcomingDeadlineTasks = data.tasks.filter((t) => !t.done && t.dueDate && [7, 3, 1].includes(daysUntil(t.dueDate)));

  const reminderCount = overdueTasks.length + dueTodayTasks.length + pendingRoutines.length + upcomingDeadlineTasks.length;

  const currentHM = new Date().toTimeString().slice(0, 5);
  const todayTimeline = [
    ...data.routines.filter(routinesForToday).map((r) => ({ key: `r-${r.id}`, id: r.id, kind: "routine", time: r.time, text: r.text, done: r.completedDates.includes(today) })),
    ...data.tasks.filter((t) => t.dueDate === today).map((t) => ({ key: `t-${t.id}`, id: t.id, kind: "task", time: t.dueTime, text: t.text, done: t.done })),
  ].sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));

  // ---- budget derived ----
  const entries = data.budget.entries;
  const income = entries.filter((e) => e.type === "receita").reduce((s, e) => s + Number(e.value), 0);
  const expense = entries.filter((e) => e.type === "despesa").reduce((s, e) => s + Number(e.value), 0);
  const balance = income - expense;
  const limit = data.budget.monthlyLimit;
  const limitPct = limit ? Math.min(100, Math.round((expense / limit) * 100)) : null;
  const categories = data.budget.categories || [];
  const categoryTotals = categories
    .map((cat) => ({
      name: cat,
      total: entries.filter((e) => e.type === "despesa" && e.category === cat).reduce((s, e) => s + Number(e.value), 0),
    }))
    .sort((a, b) => b.total - a.total);

  const pieColors = [COLORS.rose, COLORS.butter, COLORS.sage, "#8D7BA5", "#8FA3B0", "#A6785E"];
  const pieData = categoryTotals.filter((c) => c.total > 0).map((c) => ({ name: c.name, value: c.total }));

  const dailyMap = {};
  entries.forEach((e) => {
    if (!dailyMap[e.date]) dailyMap[e.date] = { date: e.date, Receita: 0, Despesa: 0 };
    dailyMap[e.date][e.type === "receita" ? "Receita" : "Despesa"] += Number(e.value);
  });
  const dailySeries = Object.values(dailyMap)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((d) => ({ ...d, label: fmtDate(d.date) }));

  const budgetTips = [];
  if (income > 0) {
    const savedPct = Math.round(((income - expense) / income) * 100);
    if (savedPct < 0) budgetTips.push(`Você gastou ${Math.abs(savedPct)}% a mais do que ganhou nesse período. Vale pausar novos gastos não essenciais até equilibrar.`);
    else if (savedPct < 10) budgetTips.push(`Você está guardando cerca de ${savedPct}% do que ganha. Tentar chegar perto de 20% já faz diferença com o tempo.`);
    else budgetTips.push(`Você está guardando por volta de ${savedPct}% do que ganha nesse período — segue assim.`);
  }
  const topCat = categoryTotals.find((c) => c.total > 0);
  if (topCat && expense > 0) {
    const pctOfExpense = Math.round((topCat.total / expense) * 100);
    budgetTips.push(`"${topCat.name}" é sua maior categoria de gasto (${pctOfExpense}% do total gasto). Vale olhar se dá pra ajustar algo ali.`);
  }
  if (limit && expense > limit) {
    budgetTips.push(`Você já passou do limite mensal em ${fmtBRL(expense - limit)}.`);
  }
  if (budgetTips.length === 0) {
    budgetTips.push("Assim que você lançar receitas e despesas, o Zelo começa a trazer sugestões personalizadas aqui.");
  }

  // ---- update helpers ----
  const update = (fn) => setData((prev) => fn(structuredClone(prev)));

  const addRoutine = (text, time, days) => {
    if (!text.trim()) return;
    update((d) => {
      d.routines.push({
        id: uid(),
        text: text.trim(),
        time: time || null,
        days: days && days.length ? days : [0, 1, 2, 3, 4, 5, 6],
        completedDates: [],
        calendarCreated: false,
      });
      return d;
    });
  };
  const markRoutineCalendarCreated = (id, eventId) =>
    update((d) => {
      const r = d.routines.find((x) => x.id === id);
      if (r) { r.calendarCreated = true; if (eventId) r.calEventId = eventId; }
      return d;
    });
  const toggleRoutine = (id) => {
    update((d) => {
      const r = d.routines.find((x) => x.id === id);
      const idx = r.completedDates.indexOf(today);
      if (idx >= 0) r.completedDates.splice(idx, 1);
      else r.completedDates.push(today);
      return d;
    });
    setAlertQueue((q) => q.filter((a) => !(a.kind === "routine" && a.id === id)));
  };
  const deleteRoutine = (id) => {
    const r = data.routines.find((x) => x.id === id);
    if (r && r.calEventId && isGoogleConnected()) gcalDelete(r.calEventId).catch(() => {});
    setAlertQueue((q) => q.filter((a) => !(a.kind === "routine" && a.id === id)));
    update((d) => {
      d.routines = d.routines.filter((x) => x.id !== id);
      return d;
    });
  };

  const addTask = (text, dueDate, dueTime, priority, remindHourly) => {
    if (!text.trim()) return;
    update((d) => {
      d.tasks.push({
        id: uid(),
        text: text.trim(),
        dueDate: dueDate || null,
        dueTime: dueTime || null,
        priority,
        done: false,
        remindHourly: true,
        createdAt: Date.now(),
      });
      return d;
    });
  };
  const toggleTask = (id) => {
    update((d) => {
      const t = d.tasks.find((x) => x.id === id);
      t.done = !t.done;
      t.lastAlertSlot = Date.now();
      return d;
    });
    setAlertQueue((q) => q.filter((a) => !(a.kind === "task" && a.id === id)));
  };
  const deleteTask = (id) => {
    const t = data.tasks.find((x) => x.id === id);
    if (t && t.calAlerts && t.calAlerts.length && isGoogleConnected()) {
      t.calAlerts.forEach((a) => { gcalDelete(a.id).catch(() => {}); });
    }
    setAlertQueue((q) => q.filter((a) => !(a.kind === "task" && a.id === id)));
    update((d) => {
      d.tasks = d.tasks.filter((x) => x.id !== id);
      return d;
    });
  };

  const addEntry = (desc, value, type, category) => {
    if (!desc.trim() || !value) return;
    update((d) => {
      d.budget.entries.unshift({
        id: uid(),
        desc: desc.trim(),
        value: Number(value),
        type,
        date: today,
        category: type === "despesa" ? category || "Outros" : null,
      });
      return d;
    });
  };
  const deleteEntry = (id) =>
    update((d) => {
      d.budget.entries = d.budget.entries.filter((x) => x.id !== id);
      return d;
    });
  const setLimitVal = (val) =>
    update((d) => {
      d.budget.monthlyLimit = val ? Number(val) : null;
      return d;
    });
  const addCategory = (text) => {
    if (!text.trim()) return;
    update((d) => {
      if (!d.budget.categories) d.budget.categories = [];
      const exists = d.budget.categories.some((c) => c.toLowerCase() === text.trim().toLowerCase());
      if (!exists) d.budget.categories.push(text.trim());
      return d;
    });
  };
  const removeCategory = (cat) =>
    update((d) => {
      d.budget.categories = d.budget.categories.filter((c) => c !== cat);
      return d;
    });

  const addGoal = (text, target, unit, deadline) => {
    if (!text.trim() || !target) return;
    update((d) => {
      d.goals.push({ id: uid(), text: text.trim(), target: Number(target), current: 0, unit: unit || "", deadline: deadline || null });
      return d;
    });
  };
  const bumpGoal = (id, delta) =>
    update((d) => {
      const g = d.goals.find((x) => x.id === id);
      g.current = Math.max(0, Math.min(g.target, g.current + delta));
      return d;
    });
  const setMonthGoal = (id) =>
    update((d) => {
      const month = todayISO().slice(0, 7);
      const same = d.monthGoal && d.monthGoal.month === month && d.monthGoal.goalId === id;
      d.monthGoal = same ? null : { month, goalId: id };
      return d;
    });
  const deleteGoal = (id) =>
    update((d) => {
      d.goals = d.goals.filter((x) => x.id !== id);
      return d;
    });

  // ---- saúde: clima e remédios ----
  const setWeatherCity = async (name) => {
    if (!name.trim()) return;
    setWeatherError("");
    try {
      const g = await geocodeCity(name.trim());
      const w = { ...DEFAULT_WEATHER, ...(data.weather || {}), ...g, cache: null };
      update((d) => { d.weather = w; return d; });
      refreshWeather(w);
    } catch (e) {
      setWeatherError("Não encontrei essa cidade. Tente escrever o nome completo.");
    }
  };
  const clearWeatherCity = () =>
    update((d) => { d.weather = { ...DEFAULT_WEATHER, threshold: (d.weather && d.weather.threshold) || 15 }; return d; });
  const setColdThreshold = (val) =>
    update((d) => {
      const n = Number(val);
      d.weather = { ...DEFAULT_WEATHER, ...(d.weather || {}), threshold: Number.isFinite(n) ? n : 15, lastColdAlert: null };
      return d;
    });

  const addMed = ({ name: medName, times, withFood, remindBefore }) => {
    if (!medName.trim() || times.length === 0) return;
    update((d) => {
      if (!d.meds) d.meds = [];
      d.meds.push({ id: uid(), name: medName.trim(), times, withFood: !!withFood, remindBefore: withFood ? Number(remindBefore) || 30 : 0, taken: {}, notify: null });
      return d;
    });
  };
  const toggleMedDose = (id, time) => {
    update((d) => {
      const m = (d.meds || []).find((x) => x.id === id);
      if (!m) return d;
      if (!m.taken) m.taken = {};
      const list = m.taken[today] || [];
      m.taken[today] = list.includes(time) ? list.filter((t) => t !== time) : [...list, time];
      // guarda só as últimas 2 semanas
      const cutoff = toISO(addDays(new Date(), -14));
      Object.keys(m.taken).forEach((k) => { if (k < cutoff) delete m.taken[k]; });
      return d;
    });
    setAlertQueue((q) => q.filter((a) => !((a.kind === "med" || a.kind === "medfood") && a.id === `${id}|${time}`)));
  };
  const deleteMed = (id) => {
    setAlertQueue((q) => q.filter((a) => !((a.kind === "med" || a.kind === "medfood") && a.id.startsWith(`${id}|`))));
    update((d) => { d.meds = (d.meds || []).filter((x) => x.id !== id); return d; });
  };

  // ---- humor do dia ----
  const recordMood = (score, note = "") => {
    update((d) => {
      if (!d.moods) d.moods = {};
      d.moods[today] = { score, note: note.trim(), at: Date.now() };
      d.moodAskedDate = today;
      return d;
    });
    setAlertQueue((q) => q.filter((a) => a.kind !== "mood"));
  };

  // ---- caixa de entrada (captura rápida) ----
  const addInbox = (text) => {
    if (!text.trim()) return;
    update((d) => {
      if (!d.inbox) d.inbox = [];
      d.inbox.unshift({ id: uid(), text: text.trim(), at: Date.now() });
      return d;
    });
  };
  const removeInbox = (id) => update((d) => { d.inbox = (d.inbox || []).filter((x) => x.id !== id); return d; });
  const inboxToTask = (item, priority) => {
    addTask(item.text, "", "", priority || "media", false);
    removeInbox(item.id);
  };
  const inboxToNote = (item) => {
    saveNote(item.text, "", null);
    removeInbox(item.id);
  };

  // ---- foco ----
  const openFocus = (task) => setFocus(task ? { id: task.id, text: task.text } : { id: null, text: "" });
  const finishFocusTask = (id) => {
    if (id) {
      update((d) => {
        const t = d.tasks.find((x) => x.id === id);
        if (t) t.done = true;
        return d;
      });
      setAlertQueue((q) => q.filter((a) => !(a.kind === "task" && a.id === id)));
    }
    setFocus(null);
  };

  const addAllergy = (text) => {
    if (!text.trim()) return;
    update((d) => {
      if (!d.allergies) d.allergies = [];
      const exists = d.allergies.some((a) => a.toLowerCase() === text.trim().toLowerCase());
      if (!exists) d.allergies.push(text.trim());
      return d;
    });
  };
  const removeAllergy = (item) =>
    update((d) => {
      d.allergies = d.allergies.filter((a) => a !== item);
      return d;
    });

  const saveNote = (text, reply, drawing) =>
    update((d) => {
      if (!d.notes) d.notes = [];
      d.notes.push({ id: uid(), text: text || "", reply: reply || "", drawing: drawing || null, createdAt: Date.now(), followUps: [] });
      return d;
    });
  const saveFollowUp = (noteId, text, reply) =>
    update((d) => {
      const n = (d.notes || []).find((x) => x.id === noteId);
      if (n) {
        if (!n.followUps) n.followUps = [];
        n.followUps.push({ id: uid(), text, reply, createdAt: Date.now() });
      }
      return d;
    });

  const tabs = [
    { id: "rotina", label: "Rotina", icon: ListChecks },
    { id: "tarefas", label: "Tarefas", icon: CheckCircle2 },
    { id: "orcamento", label: "Orçamento", icon: Wallet },
    { id: "metas", label: "Metas", icon: Target },
    { id: "saude", label: "Saúde", icon: Heart },
    { id: "notas", label: "Ideias", icon: NotebookPen },
    { id: "pensamentos", label: "Pensamentos", icon: History },
    { id: "perfil", label: "Perfil", icon: UserRound },
  ];

  return (
    <div
      style={{ background: COLORS.bg, color: COLORS.ink, fontFamily: "Karla, sans-serif" }}
      className="w-full min-h-[600px] rounded-2xl p-4 sm:p-8"
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Karla:wght@400;500;600;700&display=swap');
        .zelo-display { font-family: 'Fraunces', serif; }
      `}</style>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2" style={{ color: COLORS.sageDark }}>
            <GreetIcon size={18} />
            <span className="text-sm font-medium">
              {greeting}{data.userName ? `, ${data.userName}` : ""}
            </span>
          </div>
          <h1 className="zelo-display text-3xl sm:text-4xl font-semibold mt-1" style={{ color: COLORS.ink }}>
            Zelo cuida disso com você
          </h1>
          <p className="text-sm mt-1" style={{ color: COLORS.inkSoft }}>
            {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
          </p>
        </div>
      </div>

      {/* Alerta só quando falta alguma conexão — o resto fica na aba Perfil */}
      {(!gConnected || notifPermission !== "granted") && (
        <button
          onClick={() => setTab("perfil")}
          style={{ background: COLORS.butterBg, border: `1px solid ${COLORS.butter}88` }}
          className="w-full mb-6 rounded-xl px-4 py-3 flex items-center gap-3 text-left"
        >
          <AlertTriangle size={18} style={{ color: COLORS.butterDark, flexShrink: 0 }} />
          <span className="flex-1 text-sm" style={{ color: COLORS.ink }}>
            {!gConnected && notifPermission !== "granted"
              ? "Conecte sua conta Google e ative as notificações para o Zelo te lembrar de tudo."
              : !gConnected
              ? "Sua conta Google não está conectada: as rotinas não vão para a Agenda."
              : notifPermission === "denied"
              ? "As notificações estão bloqueadas: os avisos não vão aparecer na barra do celular."
              : "Ative as notificações para receber os avisos na barra do celular."}
          </span>
          <span className="text-xs font-medium underline shrink-0" style={{ color: COLORS.butterDark }}>Resolver</span>
        </button>
      )}

      {/* Reminders banner */}
      {reminderCount > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Bell size={16} style={{ color: COLORS.roseDark }} />
            <h2 className="text-sm font-semibold" style={{ color: COLORS.roseDark }}>
              {reminderCount} coisa{reminderCount > 1 ? "s" : ""} pedindo sua atenção
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            {overdueTasks.map((t, i) => (
              <Sticky key={t.id} tone="rose" rotate={i % 2 ? -1.5 : 1.5} style={{ maxWidth: 220 }}>
                <p className="text-xs font-semibold" style={{ color: COLORS.roseDark }}>Atrasada</p>
                <p className="text-sm">{t.text}</p>
                <p className="text-xs mt-1" style={{ color: COLORS.inkSoft }}>venceu em {fmtDate(t.dueDate)}</p>
              </Sticky>
            ))}
            {dueTodayTasks.map((t, i) => (
              <Sticky key={t.id} tone="butter" rotate={i % 2 ? 1.5 : -1.5} style={{ maxWidth: 220 }}>
                <p className="text-xs font-semibold" style={{ color: COLORS.butterDark }}>Vence hoje</p>
                <p className="text-sm">{t.text}</p>
              </Sticky>
            ))}
            {pendingRoutines.map((r, i) => (
              <Sticky key={r.id} tone="sage" rotate={i % 2 ? -1.5 : 1.5} style={{ maxWidth: 220 }}>
                <p className="text-xs font-semibold" style={{ color: COLORS.sageDark }}>Rotina de hoje</p>
                <p className="text-sm mb-2">{r.text}</p>
                <button
                  onClick={() => toggleRoutine(r.id)}
                  style={{ background: COLORS.sage, color: "white" }}
                  className="text-xs font-medium px-3 py-1 rounded-full"
                >
                  Feito
                </button>
              </Sticky>
            ))}
            {upcomingDeadlineTasks.map((t, i) => (
              <Sticky key={t.id} tone="butter" rotate={i % 2 ? -1.5 : 1.5} style={{ maxWidth: 220 }}>
                <p className="text-xs font-semibold" style={{ color: COLORS.butterDark }}>Faltam {daysUntil(t.dueDate)} dia{daysUntil(t.dueDate) > 1 ? "s" : ""}</p>
                <p className="text-sm">{t.text}</p>
                <p className="text-xs mt-1" style={{ color: COLORS.inkSoft }}>prazo {fmtDate(t.dueDate)}{t.dueTime ? ` às ${t.dueTime}` : ""}</p>
              </Sticky>
            ))}
          </div>
        </div>
      )}

      {/* Linha do tempo de hoje — página inicial */}
      {todayTimeline.length > 0 && (
        <div className="mb-6">
          <SectionCard>
            <h3 className="zelo-display text-lg mb-3">Hoje, em ordem</h3>
            <div className="flex flex-col gap-1.5">
              {todayTimeline.map((it) => {
                const isNow = it.time && Math.abs(
                  (parseInt(it.time.slice(0, 2)) * 60 + parseInt(it.time.slice(3, 5))) -
                  (parseInt(currentHM.slice(0, 2)) * 60 + parseInt(currentHM.slice(3, 5)))
                ) <= 30 && !it.done;
                return (
                  <button
                    key={it.key}
                    onClick={() => (it.kind === "routine" ? toggleRoutine(it.id) : toggleTask(it.id))}
                    style={{
                      background: isNow ? COLORS.butterBg : it.done ? COLORS.sageBg : COLORS.cardAlt,
                      border: `1px solid ${isNow ? COLORS.butter : COLORS.line}`,
                    }}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-left"
                  >
                    <span className="text-xs font-mono w-11 shrink-0" style={{ color: isNow ? COLORS.butterDark : COLORS.inkSoft }}>
                      {it.time || "—"}
                    </span>
                    {it.done ? (
                      <CheckCircle2 size={17} style={{ color: COLORS.sageDark, flexShrink: 0 }} />
                    ) : (
                      <Circle size={17} style={{ color: COLORS.inkSoft, flexShrink: 0 }} />
                    )}
                    <span className={`text-sm flex-1 ${it.done ? "line-through" : ""}`} style={{ color: it.done ? COLORS.inkSoft : COLORS.ink }}>
                      {it.text}
                    </span>
                    <span
                      style={{ background: it.kind === "routine" ? COLORS.sageBg : COLORS.roseBg, color: it.kind === "routine" ? COLORS.sageDark : COLORS.roseDark }}
                      className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0"
                    >
                      {it.kind === "routine" ? "rotina" : "tarefa"}
                    </span>
                  </button>
                );
              })}
            </div>
          </SectionCard>
        </div>
      )}

      {/* Semana: tarefas em aberto até 7 dias — página inicial */}
      <div className="mb-6">
        <OpenTasksBoard tasks={data.tasks} today={today} onToggle={toggleTask} onFocus={openFocus} onSeeAll={() => setTab("tarefas")} />
      </div>

      {/* Mês: a meta do mês */}
      <div className="mb-6">
        <MonthGoalCard goals={data.goals} monthGoal={data.monthGoal} today={today} onBump={bumpGoal} onChoose={() => setTab("metas")} />
      </div>

      {/* Caixa de entrada: captura rápida por voz ou texto */}
      <div className="mb-6">
        <InboxCard
          items={data.inbox || []}
          autoStart={captureAuto}
          onAutoStarted={() => setCaptureAuto(false)}
          onAdd={addInbox}
          onToTask={inboxToTask}
          onToNote={inboxToNote}
          onDelete={removeInbox}
        />
      </div>


      {/* Calendário da semana — página inicial */}
      <div className="mb-6">
        <SectionCard>
          <h3 className="zelo-display text-lg mb-3">Sua semana</h3>
          <CalendarView items={buildCalendarItems(data)} defaultMode="week" />
        </SectionCard>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                background: active ? COLORS.ink : COLORS.card,
                color: active ? COLORS.card : COLORS.ink,
                border: `1px solid ${active ? COLORS.ink : COLORS.line}`,
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium transition"
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ---------- ROTINA ---------- */}
      {tab === "rotina" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Rotina diária</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            Coisas que se repetem todo dia. Marque conforme for fazendo hoje.
          </p>

          <RoutineForm onAdd={addRoutine} />

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="mt-4 pt-4">
            <CalendarView items={buildCalendarItems(data, { tasks: false, goals: false })} defaultMode="week" />
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {data.routines.length === 0 && <EmptyState text="Nenhuma rotina cadastrada ainda. Adicione a primeira acima." />}
            {[...data.routines]
              .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"))
              .map((r) => {
              const done = r.completedDates.includes(today);
              const streak = r.completedDates.length;
              let minutesLate = null;
              if (r.time && !done) {
                const scheduledToday = r.days && r.days.length ? r.days.includes(new Date(nowTick).getDay()) : true;
                if (scheduledToday) {
                  const [hh, mm] = r.time.split(":").map(Number);
                  const scheduled = new Date(nowTick);
                  scheduled.setHours(hh, mm, 0, 0);
                  if (nowTick >= scheduled.getTime()) minutesLate = Math.floor((nowTick - scheduled.getTime()) / 60000);
                }
              }
              const routineTone = minutesLate === null ? null : minutesLate >= 90 ? "danger" : minutesLate >= 30 ? "butter" : "sage";
              return (
                <div
                  key={r.id}
                  style={{ background: done ? COLORS.sageBg : COLORS.cardAlt, border: `1px solid ${COLORS.line}` }}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 gap-2"
                >
                  <button onClick={() => toggleRoutine(r.id)} className="flex items-center gap-2.5 text-left flex-1 min-w-0">
                    {done ? (
                      <CheckCircle2 size={19} style={{ color: COLORS.sageDark }} />
                    ) : (
                      <Circle size={19} style={{ color: COLORS.inkSoft }} />
                    )}
                    {r.time && (
                      <span style={{ color: COLORS.sageDark }} className="text-xs font-mono shrink-0">{r.time}</span>
                    )}
                    <span className={`truncate ${done ? "line-through" : ""}`} style={{ color: done ? COLORS.inkSoft : COLORS.ink }}>
                      {r.text}
                    </span>
                    {r.days && r.days.length > 0 && r.days.length < 7 && (
                      <span className="text-[10px] shrink-0" style={{ color: COLORS.inkSoft }}>
                        {r.days.map((d) => WEEKDAY_LABELS[d]).join(" ")}
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {streak > 0 && (
                      <span className="flex items-center gap-1 text-xs" style={{ color: COLORS.butterDark }}>
                        <Flame size={13} /> {streak}
                      </span>
                    )}
                    {routineTone && (
                      <span
                        style={{
                          background: routineTone === "danger" ? COLORS.dangerBg : routineTone === "butter" ? COLORS.butterBg : COLORS.sageBg,
                          color: routineTone === "danger" ? COLORS.danger : routineTone === "butter" ? COLORS.butterDark : COLORS.sageDark,
                        }}
                        className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${routineTone === "danger" ? "animate-pulse" : ""}`}
                      >
                        <Clock size={11} /> {minutesLate}min
                      </span>
                    )}
                    {!done && (
                      <button
                        onClick={() => toggleRoutine(r.id)}
                        style={{ background: COLORS.sage, color: "white" }}
                        className="text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap"
                      >
                        Feito
                      </button>
                    )}
                    <RoutineCalendarButton
                      routineText={r.text}
                      time={r.time}
                      days={r.days}
                      alreadyCreated={!!r.calendarCreated}
                      onDone={(eventId) => markRoutineCalendarCreated(r.id, eventId)}
                    />
                    <IconBtn onClick={() => deleteRoutine(r.id)} title="Remover" danger>
                      <Trash2 size={15} />
                    </IconBtn>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* ---------- TAREFAS ---------- */}
      {tab === "tarefas" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Tarefas</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            Coisas pontuais, com ou sem prazo.
          </p>

          <TaskForm onAdd={addTask} />

          {notifPermission !== "granted" && notifPermission !== "unsupported" && (
            <button
              onClick={requestNotifications}
              style={{ background: COLORS.sageBg, color: COLORS.sageDark, border: `1px solid ${COLORS.sage}55` }}
              className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg mt-3"
            >
              <BellRing size={13} /> Ativar notificações com botões Feito / Fazer mais tarde
            </button>
          )}

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="mt-4 pt-4 mb-2">
            <CalendarView items={buildCalendarItems(data, { routines: false, goals: false })} defaultMode="week" />
          </div>

          <div className="mt-2 flex flex-col gap-2">
            {data.tasks.length === 0 && <EmptyState text="Nenhuma tarefa por aqui. Que tal adicionar uma?" />}
            {[...data.tasks]
              .sort((a, b) => (a.done === b.done ? 0 : a.done ? 1 : -1))
              .map((t) => {
                const overdue = !t.done && t.dueDate && t.dueDate < today;
                const p = PRIORITIES[t.priority] || PRIORITIES.baixa;
                const cadence = CADENCE_TEXT[t.priority] || CADENCE_TEXT.media;
                return (
                  <div
                    key={t.id}
                    style={{
                      background: t.done ? COLORS.cardAlt : overdue ? COLORS.dangerBg : COLORS.cardAlt,
                      border: `1px solid ${overdue ? COLORS.danger + "66" : COLORS.line}`,
                    }}
                    className="flex items-center justify-between rounded-lg px-3 py-2.5 gap-2"
                  >
                    <button onClick={() => toggleTask(t.id)} className="flex items-center gap-2.5 text-left flex-1 min-w-0">
                      {t.done ? (
                        <CheckCircle2 size={19} style={{ color: COLORS.sageDark, flexShrink: 0 }} />
                      ) : (
                        <Circle size={19} style={{ color: COLORS.inkSoft, flexShrink: 0 }} />
                      )}
                      <span className="min-w-0">
                        <span className={`block truncate ${t.done ? "line-through" : ""}`} style={{ color: t.done ? COLORS.inkSoft : COLORS.ink }}>
                          {t.text}
                        </span>
                        {t.dueDate && (
                          <span className="text-xs" style={{ color: overdue ? COLORS.danger : COLORS.inkSoft }}>
                            {overdue ? "atrasada · " : "prazo "}{fmtDate(t.dueDate)}{t.dueTime ? ` às ${t.dueTime}` : ""}
                          </span>
                        )}
                      </span>
                    </button>
                    <span
                      style={{ background: p.bg, color: p.color }}
                      className="text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
                      title={`Alerta ${cadence}`}
                    >
                      {p.label} · {cadence}
                    </span>
                    {!t.done && (
                      <button
                        onClick={() => openFocus(t)}
                        title="Foco nesta tarefa"
                        style={{ background: COLORS.ink, color: COLORS.card }}
                        className="flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full shrink-0"
                      >
                        <Timer size={13} /> Foco
                      </button>
                    )}
                    <IconBtn onClick={() => deleteTask(t.id)} title="Remover" danger>
                      <Trash2 size={15} />
                    </IconBtn>
                  </div>
                );
              })}
          </div>
        </SectionCard>
      )}

      {/* ---------- ORÇAMENTO ---------- */}
      {tab === "orcamento" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Orçamento</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            Controle simples de entradas e saídas.
          </p>

          <div className="grid grid-cols-3 gap-3 mb-5">
            <div style={{ background: COLORS.sageBg }} className="rounded-xl p-3">
              <p className="text-xs flex items-center gap-1" style={{ color: COLORS.sageDark }}><TrendingUp size={13} /> Receitas</p>
              <p className="text-lg font-semibold mt-0.5" style={{ color: COLORS.sageDark }}>{fmtBRL(income)}</p>
            </div>
            <div style={{ background: COLORS.roseBg }} className="rounded-xl p-3">
              <p className="text-xs flex items-center gap-1" style={{ color: COLORS.roseDark }}><TrendingDown size={13} /> Despesas</p>
              <p className="text-lg font-semibold mt-0.5" style={{ color: COLORS.roseDark }}>{fmtBRL(expense)}</p>
            </div>
            <div style={{ background: balance >= 0 ? COLORS.butterBg : COLORS.dangerBg }} className="rounded-xl p-3">
              <p className="text-xs flex items-center gap-1" style={{ color: balance >= 0 ? COLORS.butterDark : COLORS.danger }}><PiggyBank size={13} /> Saldo</p>
              <p className="text-lg font-semibold mt-0.5" style={{ color: balance >= 0 ? COLORS.butterDark : COLORS.danger }}>{fmtBRL(balance)}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-5">
            <label className="text-xs" style={{ color: COLORS.inkSoft }}>Limite mensal de gastos (opcional):</label>
            <input
              type="number"
              defaultValue={limit || ""}
              placeholder="ex: 2000"
              onBlur={(e) => setLimitVal(e.target.value)}
              style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
              className="rounded-md px-2 py-1 text-sm w-28 outline-none"
            />
          </div>
          {limit && (
            <div className="mb-5">
              <div className="flex justify-between text-xs mb-1" style={{ color: COLORS.inkSoft }}>
                <span>Gasto do período</span>
                <span>{limitPct}% de {fmtBRL(limit)}</span>
              </div>
              <div style={{ background: COLORS.line }} className="h-2 rounded-full overflow-hidden">
                <div
                  style={{ width: `${limitPct}%`, background: limitPct >= 100 ? COLORS.danger : limitPct >= 75 ? COLORS.butter : COLORS.sage }}
                  className="h-full rounded-full transition-all"
                />
              </div>
            </div>
          )}

          <div className="mb-6">
            <p className="text-xs uppercase tracking-wide mb-2" style={{ color: COLORS.inkSoft }}>Ganhos x Gastos</p>
            <div style={{ height: 180 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySeries.length ? dailySeries : [{ label: "—", Receita: 0, Despesa: 0 }]}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.line} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: COLORS.inkSoft }} />
                  <YAxis tick={{ fontSize: 10, fill: COLORS.inkSoft }} width={36} />
                  <Tooltip
                    contentStyle={{ background: COLORS.card, border: `1px solid ${COLORS.line}`, borderRadius: 8, fontSize: 12 }}
                    formatter={(v) => fmtBRL(v)}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Receita" fill={COLORS.sage} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Despesa" fill={COLORS.rose} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {pieData.length > 0 && (
            <div className="mb-6">
              <p className="text-xs uppercase tracking-wide mb-2" style={{ color: COLORS.inkSoft }}>Gastos por categoria</p>
              <div style={{ height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                      {pieData.map((entry, i) => <Cell key={entry.name} fill={pieColors[i % pieColors.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: COLORS.card, border: `1px solid ${COLORS.line}`, borderRadius: 8, fontSize: 12 }} formatter={(v) => fmtBRL(v)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div style={{ background: COLORS.sageBg, borderLeft: `4px solid ${COLORS.sage}` }} className="rounded-lg px-4 py-3 mb-6">
            <p className="text-xs font-semibold flex items-center gap-1.5 mb-1.5" style={{ color: COLORS.sageDark }}>
              <Lightbulb size={14} /> Sugestões do Zelo
            </p>
            <ul className="flex flex-col gap-1">
              {budgetTips.map((tip, i) => (
                <li key={i} className="text-sm" style={{ color: COLORS.ink }}>• {tip}</li>
              ))}
            </ul>
          </div>

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="pt-4 mb-5">
            <p className="text-xs uppercase tracking-wide mb-2" style={{ color: COLORS.inkSoft }}>Categorias</p>
            <CategoryForm onAdd={addCategory} />
            <div className="flex flex-wrap gap-2 mt-3">
              {categories.length === 0 && (
                <p className="text-xs italic" style={{ color: COLORS.inkSoft }}>Nenhuma categoria ainda.</p>
              )}
              {categories.map((c) => (
                <span
                  key={c}
                  style={{ background: COLORS.butterBg, color: COLORS.butterDark, border: `1px solid ${COLORS.butter}55` }}
                  className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                >
                  {c}
                  <button onClick={() => removeCategory(c)}><X size={12} /></button>
                </span>
              ))}
            </div>

            {expense > 0 && categoryTotals.some((c) => c.total > 0) && (
              <div className="mt-4 flex flex-col gap-2">
                {categoryTotals.filter((c) => c.total > 0).map((c) => {
                  const pct = Math.round((c.total / expense) * 100);
                  return (
                    <div key={c.name}>
                      <div className="flex justify-between text-xs mb-1">
                        <span style={{ color: COLORS.ink }}>{c.name}</span>
                        <span style={{ color: COLORS.inkSoft }}>{fmtBRL(c.total)} · {pct}%</span>
                      </div>
                      <div style={{ background: COLORS.line }} className="h-1.5 rounded-full overflow-hidden">
                        <div style={{ width: `${pct}%`, background: COLORS.rose }} className="h-full rounded-full transition-all" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <EntryForm onAdd={addEntry} categories={categories} />

          <div className="mt-4 flex flex-col gap-1.5">
            {entries.length === 0 && <EmptyState text="Nenhum lançamento ainda." />}
            {entries.map((e) => (
              <div
                key={e.id}
                style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }}
                className="flex items-center justify-between rounded-lg px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {e.type === "receita" ? (
                    <TrendingUp size={15} style={{ color: COLORS.sageDark }} />
                  ) : (
                    <TrendingDown size={15} style={{ color: COLORS.roseDark }} />
                  )}
                  <span className="truncate text-sm">{e.desc}</span>
                  {e.category && (
                    <span style={{ background: COLORS.butterBg, color: COLORS.butterDark }} className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0">
                      {e.category}
                    </span>
                  )}
                  <span className="text-xs shrink-0" style={{ color: COLORS.inkSoft }}>{fmtDate(e.date)}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="text-sm font-medium"
                    style={{ color: e.type === "receita" ? COLORS.sageDark : COLORS.roseDark }}
                  >
                    {e.type === "receita" ? "+" : "−"}{fmtBRL(e.value)}
                  </span>
                  <IconBtn onClick={() => deleteEntry(e.id)} title="Remover" danger>
                    <Trash2 size={14} />
                  </IconBtn>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* ---------- METAS ---------- */}
      {tab === "metas" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Metas</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            O que você está construindo aos poucos.
          </p>

          <GoalForm onAdd={addGoal} />

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="mt-4 pt-4 mb-2">
            <CalendarView items={buildCalendarItems(data, { routines: false, tasks: false })} defaultMode="week" />
          </div>

          <div className="mt-4 grid sm:grid-cols-2 gap-3">
            {data.goals.length === 0 && <EmptyState text="Nenhuma meta ainda. Defina a primeira acima." />}
            {data.goals.map((g) => {
              const pct = Math.round((g.current / g.target) * 100);
              const complete = pct >= 100;
              return (
                <div
                  key={g.id}
                  style={{ background: complete ? COLORS.butterBg : COLORS.cardAlt, border: `1px solid ${COLORS.line}` }}
                  className="rounded-xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium flex items-center gap-1.5">
                      {complete && <Sparkles size={14} style={{ color: COLORS.butterDark }} />}
                      {g.text}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      {(() => {
                        const isMonth = data.monthGoal && data.monthGoal.month === today.slice(0, 7) && data.monthGoal.goalId === g.id;
                        return (
                          <button
                            onClick={() => setMonthGoal(g.id)}
                            title={isMonth ? "Tirar de meta do mês" : "Escolher como meta do mês"}
                            style={{
                              background: isMonth ? COLORS.ink : "transparent",
                              color: isMonth ? COLORS.card : COLORS.inkSoft,
                              border: `1px solid ${isMonth ? COLORS.ink : COLORS.line}`,
                            }}
                            className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full"
                          >
                            <Target size={12} /> {isMonth ? "Meta do mês" : "Meta do mês?"}
                          </button>
                        );
                      })()}
                      <IconBtn onClick={() => deleteGoal(g.id)} title="Remover" danger>
                        <Trash2 size={14} />
                      </IconBtn>
                    </div>
                  </div>
                  {g.deadline && (
                    <p className="text-xs mt-0.5" style={{ color: COLORS.inkSoft }}>até {fmtDate(g.deadline)}</p>
                  )}
                  <div className="mt-2">
                    <div style={{ background: COLORS.line }} className="h-2 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, pct)}%`, background: complete ? COLORS.butter : COLORS.sage }}
                        className="h-full rounded-full transition-all"
                      />
                    </div>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-xs" style={{ color: COLORS.inkSoft }}>
                        {g.current}{g.unit} de {g.target}{g.unit} ({pct}%)
                      </span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => bumpGoal(g.id, -1)}
                          style={{ border: `1px solid ${COLORS.line}` }}
                          className="w-6 h-6 rounded-md text-xs"
                        >−</button>
                        <button
                          onClick={() => bumpGoal(g.id, 1)}
                          style={{ border: `1px solid ${COLORS.line}` }}
                          className="w-6 h-6 rounded-md text-xs"
                        >+</button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* ---------- PERFIL ---------- */}
      {tab === "perfil" && (
        <div className="flex flex-col gap-6">
          <SectionCard>
            <h3 className="zelo-display text-xl mb-1">Perfil</h3>
            <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>Como o Zelo te conhece e com o que ele está conectado.</p>
            <label className="text-xs uppercase tracking-wide" style={{ color: COLORS.inkSoft }}>Como te chamo?</label>
            <div className="mt-1 max-w-sm">
              <TextInput
                placeholder="Seu nome"
                defaultValue={data.userName}
                onBlur={(e) => update((d) => { d.userName = e.target.value; return d; })}
              />
            </div>
            <p className="text-xs mt-4" style={{ color: COLORS.inkSoft }}>
              Seus dados ficam guardados só neste aparelho. A chave da IA (opcional) é configurada no ⚙️, no canto inferior esquerdo.
            </p>
          </SectionCard>
          <ConnectionStatus gConnected={gConnected} notifPermission={notifPermission} onRequestNotifications={requestNotifications} />
        </div>
      )}

      {/* ---------- SAÚDE ---------- */}
      {tab === "saude" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Saúde</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            Clima, remédios e alergias. O Zelo te avisa na hora certa.
          </p>

          <div className="mb-5">
            <MoodCard moods={data.moods || {}} today={today} onRecord={recordMood} embedded />
          </div>

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="pt-5" />
          <WeatherSection
            weather={data.weather || DEFAULT_WEATHER}
            nowTick={nowTick}
            busy={weatherBusy}
            error={weatherError}
            onSetCity={setWeatherCity}
            onClearCity={clearWeatherCity}
            onRefresh={() => refreshWeather(data.weather)}
            onThreshold={setColdThreshold}
          />

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="mt-5 pt-5">
            <MedsSection meds={data.meds || []} today={today} onAdd={addMed} onToggle={toggleMedDose} onDelete={deleteMed} />
          </div>

          <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="mt-5 pt-4">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="text-sm" style={{ color: COLORS.inkSoft }}>Alergias:</span>
              {(data.allergies || []).length === 0 && (
                <span className="text-xs italic" style={{ color: COLORS.inkSoft }}>nenhuma cadastrada</span>
              )}
              {(data.allergies || []).map((a) => (
                <span
                  key={a}
                  style={{ background: COLORS.roseBg, color: COLORS.roseDark, border: `1px solid ${COLORS.rose}55` }}
                  className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                >
                  {a}
                  <button onClick={() => removeAllergy(a)} aria-label={`Remover ${a}`}><X size={12} /></button>
                </span>
              ))}
            </div>
            <AllergyForm onAdd={addAllergy} />
          </div>
        </SectionCard>
      )}

      {/* ---------- IDEIAS ---------- */}
      {tab === "notas" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Ideias</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            Um espaço pra desabafar, pensar alto ou soltar uma ideia. O Zelo lê e responde como quem se importa.
          </p>
          <NoteComposer contextStr={buildContext(data)} onSaved={saveNote} />
          <p className="text-xs mt-5" style={{ color: COLORS.inkSoft }}>
            Tudo que você escrever aqui fica guardado na aba <strong>Pensamentos</strong>, pra você voltar depois.
          </p>
        </SectionCard>
      )}

      {/* ---------- PENSAMENTOS ---------- */}
      {tab === "pensamentos" && (
        <SectionCard>
          <h3 className="zelo-display text-xl mb-1">Pensamentos</h3>
          <p className="text-sm mb-4" style={{ color: COLORS.inkSoft }}>
            Suas ideias anteriores. Volte em qualquer uma pra comentar algo novo ou revisitar o assunto.
          </p>
          <DrawingPad onSave={(caption, dataUrl) => saveNote(caption, "", dataUrl)} />
          <div className="flex flex-col gap-3">
            {(data.notes || []).length === 0 && <EmptyState text="Nenhuma nota ainda. Escreva a primeira na aba Notas." />}
            {[...(data.notes || [])].reverse().map((n) => (
              <NoteThread key={n.id} note={n} contextStr={buildContext(data)} onFollowUp={saveFollowUp} />
            ))}
          </div>
        </SectionCard>
      )}

      <AlertCenter
        queue={alertQueue}
        onDone={completeItem}
        onClose={dismissAlert}
        onMood={recordMood}
        onFocusTask={(id) => {
          const t = data.tasks.find((x) => x.id === id);
          if (id) dismissAlert("task", id);
          const firstOpen = [...data.tasks].filter((x) => !x.done).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))[0];
          openFocus(t || firstOpen || null);
        }}
      />
      {focus && <FocusMode task={focus} onFinish={finishFocusTask} onClose={() => setFocus(null)} />}
      <VoiceFab categories={categories} addEntry={addEntry} addCategory={addCategory} addTask={addTask} saveNote={saveNote} />
    </div>
  );
}

function friendlyGoogleError(e) {
  const m = String((e && e.message) || e || "");
  if (m === "NO_CLIENT_ID") return "Falta colar o Client ID do Google (passo a passo no chat).";
  if (m.includes("popup_closed") || m.includes("popup_failed")) return "A janela do Google foi fechada ou bloqueada. Toque em Conectar de novo e permita o pop-up.";
  if (m.includes("access_denied")) return "Acesso negado. Confira se o seu e-mail foi adicionado como usuário de teste no Google Cloud.";
  if (m.includes("redirect_uri") || m.includes("origin")) return "O endereço do app não está liberado no Google Cloud (Origens JavaScript autorizadas).";
  return m || "Não consegui conectar agora.";
}

function ConnectionRow({ label, icon: Icon, tone, text, children }) {
  const colors = {
    idle: { bg: COLORS.cardAlt, fg: COLORS.inkSoft },
    connected: { bg: COLORS.sageBg, fg: COLORS.sageDark },
    disconnected: { bg: COLORS.dangerBg, fg: COLORS.danger },
    warn: { bg: COLORS.butterBg, fg: COLORS.butterDark },
  };
  const c = colors[tone] || colors.idle;
  return (
    <div style={{ background: c.bg }} className="flex items-center gap-2.5 rounded-lg px-3 py-2.5">
      <Icon size={16} style={{ color: c.fg, flexShrink: 0 }} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold" style={{ color: c.fg }}>{label}</p>
        <p className="text-xs truncate" style={{ color: c.fg }}>{text}</p>
      </div>
      {children}
    </div>
  );
}

function GoogleRow({ connected }) {
  const [clientId, setClientIdState] = useState(getClientId());
  const [draft, setDraft] = useState("");
  const [account, setAccount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadAccount = async () => {
    try {
      const info = await gcalAccount();
      setAccount(info.account);
    } catch (e) {
      setAccount(null);
    }
  };
  useEffect(() => {
    if (connected) loadAccount();
    else setAccount(null);
  }, [connected]);

  const connect = async () => {
    setBusy(true);
    setError("");
    try {
      await connectGoogle();
    } catch (e) {
      setError(friendlyGoogleError(e));
    } finally {
      setBusy(false);
    }
  };
  const saveClient = () => {
    setClientId(draft);
    setClientIdState(getClientId());
    setDraft("");
  };

  const hasClient = !!clientId;
  const tone = connected ? "connected" : hasClient && wasGoogleConnected() ? "warn" : "disconnected";
  const text = connected
    ? account || "conectado"
    : !hasClient
    ? "falta configurar (Client ID do Google)"
    : wasGoogleConnected()
    ? "sessão expirou — toque em Conectar"
    : "não conectado";

  return (
    <>
      <ConnectionRow label="Google Agenda" icon={CalendarClock} tone={tone} text={text}>
        {busy ? (
          <Loader2 size={14} className="animate-spin" />
        ) : connected ? (
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={loadAccount} title="Verificar de novo" className="p-1 rounded-md hover:bg-black/5"><RefreshCw size={13} /></button>
            <button onClick={() => disconnectGoogle()} title="Desconectar" className="p-1 rounded-md hover:bg-black/5"><X size={13} /></button>
          </div>
        ) : hasClient ? (
          <button onClick={connect} style={{ background: COLORS.sage, color: "white" }} className="text-xs font-medium px-3 py-1 rounded-full shrink-0">
            Conectar
          </button>
        ) : null}
      </ConnectionRow>
      {!hasClient && (
        <div className="flex gap-2">
          <TextInput value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Cole aqui o Client ID do Google (termina em .apps.googleusercontent.com)" />
          <button onClick={saveClient} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 text-xs shrink-0">Salvar</button>
        </div>
      )}
      {hasClient && !connected && hasLocalClientId() && (
        <button
          onClick={() => { setClientId(""); setClientIdState(""); }}
          className="text-[11px] underline self-start"
          style={{ color: COLORS.inkSoft }}
        >
          trocar o Client ID
        </button>
      )}
      {error && <p className="text-xs" style={{ color: COLORS.danger }}>{error}</p>}
    </>
  );
}

function ConnectionStatus({ gConnected, notifPermission, onRequestNotifications }) {
  const notifTone = notifPermission === "granted" ? "connected" : notifPermission === "denied" ? "disconnected" : "warn";
  const notifText =
    notifPermission === "granted" ? "ativadas (com botões Feito / Fazer mais tarde)" :
    notifPermission === "denied" ? "bloqueadas — libere nas configurações do navegador" :
    notifPermission === "unsupported" ? "este navegador não suporta" : "desativadas";

  return (
    <SectionCard>
      <div className="flex items-center justify-between mb-3">
        <h3 className="zelo-display text-lg">Conexões</h3>
        <p className="text-xs" style={{ color: COLORS.inkSoft }}>agenda e alertas</p>
      </div>
      <div className="flex flex-col gap-2">
        <GoogleRow connected={gConnected} />
        <ConnectionRow label="Notificações do aparelho" icon={BellRing} tone={notifTone} text={notifText}>
          {notifPermission !== "granted" && notifPermission !== "denied" && notifPermission !== "unsupported" && (
            <button onClick={onRequestNotifications} style={{ background: COLORS.sage, color: "white" }} className="text-xs font-medium px-3 py-1 rounded-full shrink-0">
              Ativar
            </button>
          )}
        </ConnectionRow>
      </div>
      <p className="text-xs mt-3" style={{ color: COLORS.inkSoft }}>
        Só as rotinas vão para o Google Agenda. Tarefas, remédios e avisos de frio ficam aqui no Zelo, com notificação no celular.
        O Zelo só pede acesso à sua Agenda quando você toca em Conectar.
      </p>
    </SectionCard>
  );
}

const RRULE_DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// Primeira ocorrência futura que cai num dos dias escolhidos
function nextOccurrence(time, days) {
  const [hh, mm] = (time || "08:00").split(":").map(Number);
  const allowed = days && days.length ? days : [0, 1, 2, 3, 4, 5, 6];
  const now = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() > now.getTime() && allowed.includes(d.getDay())) return d;
  }
  return new Date(now.getTime() + 3600000);
}

// Cria UM evento recorrente semanal (nos dias escolhidos). Devolve o id do evento.
async function createRoutineRecurringEvent(routineText, time, days) {
  if (!isGoogleConnected()) await connectGoogle();
  const start = nextOccurrence(time, days);
  const byday = (days && days.length ? days : [0, 1, 2, 3, 4, 5, 6]).map((d) => RRULE_DAY[d]).join(",");
  return gcalInsert({
    title: `Rotina: ${routineText}`,
    description: "Rotina do Zelo. Abra o app e toque em Feito.",
    startISO: start.toISOString(),
    minutes: 20,
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${byday}`],
    reminderMinutes: 0,
  });
}

function RoutineCalendarButton({ routineText, time, days, alreadyCreated, onDone }) {
  const [status, setStatus] = useState(alreadyCreated ? "done" : "idle");
  const create = async () => {
    setStatus("loading");
    try {
      const eventId = await createRoutineRecurringEvent(routineText, time, days);
      setStatus("done");
      if (onDone) onDone(eventId);
    } catch (e) {
      setStatus("error");
    }
  };
  useEffect(() => { if (!alreadyCreated && isGoogleConnected()) create(); }, []);
  if (status === "done") {
    return (
      <span className="flex items-center gap-1 text-xs whitespace-nowrap" style={{ color: COLORS.sageDark }}>
        <CalendarClock size={12} /> na agenda
      </span>
    );
  }
  return (
    <button
      onClick={create}
      disabled={status === "loading"}
      title="Criar evento recorrente no Google Agenda"
      style={{ color: COLORS.inkSoft }}
      className="flex items-center gap-1 text-xs px-1.5 py-1 rounded-md hover:bg-black/5 disabled:opacity-60 whitespace-nowrap"
    >
      {status === "loading" ? <Loader2 size={12} className="animate-spin" /> : <CalendarClock size={12} />}
      {status === "error" ? "tentar de novo" : status === "loading" ? "" : "agenda"}
    </button>
  );
}

// Alerta na tela. Tarefas/rotinas/remédios: "Fazer mais tarde" + "Feito".
// "Fazer mais tarde" só fecha: o aviso volta no próximo horário do ciclo.
// Avisos informativos (coma algo antes, frio): "Fechar" + "Entendi".
const INFO_ALERT_KINDS = ["medfood", "cold"];
const ALERT_STYLES = {
  task: { accent: COLORS.rose, dark: COLORS.roseDark, later: "Fazer mais tarde", primary: "Feito", done: true },
  routine: { accent: COLORS.sage, dark: COLORS.sageDark, later: "Mais tarde", primary: "Feito", done: true },
  med: { accent: COLORS.sage, dark: COLORS.sageDark, later: "Mais tarde", primary: "Tomei", done: true },
  medfood: { accent: COLORS.butter, dark: COLORS.butterDark, later: "Fechar", primary: "Entendi", done: false },
  cold: { accent: "#8FA3B0", dark: "#3F5563", later: "Fechar", primary: "Entendi", done: false },
  mood: { accent: COLORS.sage, dark: COLORS.sageDark, later: "Depois", primary: "", done: false },
};

function AlertCenter({ queue, onDone, onClose, onMood, onFocusTask }) {
  if (!queue || queue.length === 0) return null;
  const a = queue[0];
  const st = ALERT_STYLES[a.kind] || ALERT_STYLES.task;
  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 60, pointerEvents: "none" }} className="p-3 flex justify-center">
      <div
        style={{ background: COLORS.card, border: `2px solid ${st.accent}`, boxShadow: "0 10px 30px rgba(58,50,38,0.3)", pointerEvents: "auto" }}
        className="w-full max-w-md rounded-2xl p-4"
      >
        <div className="flex items-center justify-between mb-1">
          <p className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: st.dark }}>
            <BellRing size={13} /> {a.title}
          </p>
          {queue.length > 1 && <span className="text-xs" style={{ color: COLORS.inkSoft }}>+{queue.length - 1} aguardando</span>}
        </div>
        {a.nag && <p className="text-base font-semibold mb-1" style={{ color: a.level >= 3 ? COLORS.danger : COLORS.ink }}>{a.nag}</p>}
        <p className={`${a.nag ? "text-sm" : "text-base font-medium"} mb-3`} style={{ color: a.nag ? COLORS.inkSoft : COLORS.ink }}>{a.body}</p>

        {a.kind === "mood" ? (
          <>
            <div className="flex justify-between gap-1 mb-3">
              {MOOD_LEVELS.map((m) => (
                <button
                  key={m.v}
                  onClick={() => onMood(m.v)}
                  aria-label={m.label}
                  title={m.label}
                  style={{ border: `1px solid ${COLORS.line}`, color: m.color }}
                  className="flex-1 flex flex-col items-center gap-1 rounded-xl py-2 hover:bg-black/5"
                >
                  <m.Icon size={24} />
                  <span className="text-[10px]" style={{ color: COLORS.inkSoft }}>{m.label}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={() => onClose(a.kind, a.id)} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft, flex: 1 }} className="rounded-xl py-3 text-sm font-medium">
                Depois
              </button>
              {a.busy && (
                <button
                  onClick={() => { onClose(a.kind, a.id); onFocusTask(null); }}
                  style={{ background: COLORS.ink, color: COLORS.card, flex: 2 }}
                  className="rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-1.5"
                >
                  <Timer size={16} /> Preciso de foco
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={() => onClose(a.kind, a.id)}
              style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft, flex: 1 }}
              className="rounded-xl py-3 text-sm font-medium"
            >
              {st.later}
            </button>
            {a.kind === "task" && a.level >= NAG_MESSAGES.length && (
              <button
                onClick={() => onFocusTask(a.id)}
                style={{ background: COLORS.ink, color: COLORS.card, flex: 1 }}
                className="rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-1.5"
              >
                <Timer size={16} /> Foco
              </button>
            )}
            <button
              onClick={() => (st.done ? onDone(a.kind, a.id) : onClose(a.kind, a.id))}
              style={{ background: COLORS.sage, color: "white", flex: 2 }}
              className="rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              {st.done && <CheckCircle2 size={16} />} {st.primary}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function NoteComposer({ contextStr, onSaved }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastReply, setLastReply] = useState("");

  const submit = async () => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const reply = await callZeloReflection(text, contextStr);
      setLastReply(reply);
      onSaved(text, reply);
      setText("");
    } catch (e) {
      setLastReply("Não consegui pensar nisso agora. Tenta de novo em instantes?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Desabafa aqui, pensa alto, ou só escreve o que tá passando pela cabeça..."
        rows={4}
        style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
        className="rounded-lg px-3 py-2 text-sm outline-none w-full resize-none"
      />
      <button
        onClick={submit}
        disabled={loading || !text.trim()}
        style={{ background: COLORS.sage, color: "white" }}
        className="mt-2 flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-60"
      >
        {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
        {loading ? "Pensando..." : "Compartilhar"}
      </button>
      {lastReply && !loading && (
        <div style={{ background: COLORS.sageBg, borderLeft: `4px solid ${COLORS.sage}` }} className="rounded-lg px-4 py-3 mt-4">
          <p className="text-xs font-semibold mb-1" style={{ color: COLORS.sageDark }}>Zelo</p>
          <p className="text-sm whitespace-pre-wrap" style={{ color: COLORS.ink }}>{lastReply}</p>
        </div>
      )}
    </div>
  );
}

function NoteThread({ note, contextStr, onFollowUp }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const submit = async () => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const reply = await callZeloReflection(text, contextStr);
      onFollowUp(note.id, text, reply);
      setText("");
      setOpen(false);
    } catch (e) {
      // silencioso: usuário pode tentar de novo
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }} className="rounded-xl p-4">
      <p className="text-xs mb-1" style={{ color: COLORS.inkSoft }}>{new Date(note.createdAt).toLocaleString("pt-BR")}</p>
      {note.drawing && (
        <img src={note.drawing} alt="Desenho da ideia" className="rounded-lg mb-2 w-full" style={{ border: `1px solid ${COLORS.line}` }} />
      )}
      {note.text && <p className="text-sm mb-2" style={{ color: COLORS.ink }}>{note.text}</p>}
      {note.reply && (
        <div style={{ background: COLORS.sageBg, borderLeft: `3px solid ${COLORS.sage}` }} className="rounded-lg px-3 py-2 mb-2">
          <p className="text-xs font-semibold mb-0.5" style={{ color: COLORS.sageDark }}>Zelo</p>
          <p className="text-sm whitespace-pre-wrap">{note.reply}</p>
        </div>
      )}
      {(note.followUps || []).map((f) => (
        <div key={f.id} className="ml-3 mt-2 pl-3" style={{ borderLeft: `2px solid ${COLORS.line}` }}>
          <p className="text-xs mb-1" style={{ color: COLORS.inkSoft }}>{new Date(f.createdAt).toLocaleString("pt-BR")}</p>
          <p className="text-sm mb-1">{f.text}</p>
          {f.reply && (
            <div style={{ background: COLORS.sageBg, borderLeft: `3px solid ${COLORS.sage}` }} className="rounded-lg px-3 py-2">
              <p className="text-xs font-semibold mb-0.5" style={{ color: COLORS.sageDark }}>Zelo</p>
              <p className="text-sm whitespace-pre-wrap">{f.reply}</p>
            </div>
          )}
        </div>
      ))}
      {!open ? (
        <button onClick={() => setOpen(true)} className="text-xs mt-2 font-medium" style={{ color: COLORS.sageDark }}>
          + revisitar / comentar
        </button>
      ) : (
        <div className="mt-2 flex gap-2">
          <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="O que mais você quer pensar sobre isso?" onKeyDown={(e) => e.key === "Enter" && submit()} />
          <button onClick={submit} disabled={loading} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center disabled:opacity-60">
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </div>
      )}
    </div>
  );
}

function VoiceFab({ categories, addEntry, addCategory, addTask, saveNote }) {
  const [status, setStatus] = useState("idle"); // idle|listening|thinking|confirm|unsupported|error
  const [kind, setKind] = useState("expense"); // expense|note|task
  const [transcript, setTranscript] = useState("");
  const [parsed, setParsed] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [typedFallback, setTypedFallback] = useState("");
  const gotResultRef = useRef(false);

  const start = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setStatus("unsupported"); return; }
    gotResultRef.current = false;
    setErrorMsg("");
    let rec;
    try {
      rec = new SR();
      rec.lang = "pt-BR";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        gotResultRef.current = true;
        const t = e.results[0][0].transcript;
        setTranscript(t);
        route(t);
      };
      rec.onerror = (e) => {
        gotResultRef.current = true;
        const map = {
          "not-allowed": "O navegador bloqueou o microfone aqui dentro do artefato. Isso costuma acontecer nesse ambiente — use o campo de texto abaixo como alternativa, ou tente abrir o link publicado do Zelo direto (fora do chat).",
          "service-not-allowed": "O microfone não está liberado aqui. Use o campo de texto abaixo por enquanto.",
          "no-speech": "Não peguei nenhum som. Tenta falar logo depois de tocar, ou usa o campo de texto abaixo.",
          "audio-capture": "Não encontrei microfone disponível nesse dispositivo. Usa o campo de texto abaixo.",
        };
        setErrorMsg(map[e.error] || "Não consegui ouvir agora. Usa o campo de texto abaixo.");
        setStatus("error");
      };
      rec.onend = () => {
        if (!gotResultRef.current) {
          setErrorMsg((prev) => prev || "Não peguei nada. Usa o campo de texto abaixo.");
          setStatus((s) => (s === "listening" ? "error" : s));
        }
      };
      setStatus("listening");
      setParsed(null);
      rec.start();
    } catch (err) {
      setErrorMsg("Esse navegador não deixou eu usar o microfone aqui. Usa o campo de texto abaixo.");
      setStatus("error");
    }
  };

  // Roteia pelo início da fala: "gasto"/"custo" → orçamento, "pensamento" → ideia, "incluir tarefa"/"tarefa" → tarefa
  const route = (text) => {
    const lower = text.trim().toLowerCase();
    if (lower.startsWith("pensamento")) {
      const noteText = text.trim().replace(/^pensamento\s*[:\-]?\s*/i, "").trim();
      setKind("note");
      setParsed({ text: noteText || text.trim() });
      setStatus("confirm");
      return;
    }
    if (lower.startsWith("incluir tarefa") || lower.startsWith("tarefa") || lower.startsWith("criar tarefa")) {
      interpretTask(text);
      return;
    }
    interpretExpense(text);
  };

  const interpretExpense = async (text) => {
    setStatus("thinking");
    setKind("expense");
    try {
      const prompt = `Extraia um lançamento financeiro da fala do usuário. Categorias existentes: ${categories.join(", ") || "nenhuma"}. Fala: "${text}". Responda APENAS com JSON, sem markdown: {"desc": "descrição curta", "value": numero, "type": "despesa" ou "receita", "category": "uma categoria existente que combine, ou uma nova sugestão curta se nenhuma encaixar"}.`;
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 1000, messages: [{ role: "user", content: prompt }] }),
      });
      const json = await response.json();
      const raw = (json.content || []).map((b) => b.text || "").join("");
      const clean = raw.replace(/```json|```/g, "").trim();
      setParsed(JSON.parse(clean));
      setStatus("confirm");
    } catch (e) {
      setErrorMsg("Não consegui entender o gasto. Tenta de novo ou digita abaixo.");
      setStatus("error");
    }
  };

  const interpretTask = async (text) => {
    setStatus("thinking");
    setKind("task");
    try {
      const prompt = `Extraia uma tarefa do comando de voz do usuário. Hoje é ${todayISO()} (formato AAAA-MM-DD). Comando: "${text}". Responda APENAS com JSON, sem markdown: {"text": "descrição curta da tarefa, sem a palavra 'tarefa' no início", "date": "AAAA-MM-DD, ou null se não foi dita nenhuma data", "time": "HH:MM, ou null se não foi dito nenhum horário"}.`;
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 1000, messages: [{ role: "user", content: prompt }] }),
      });
      const json = await response.json();
      const raw = (json.content || []).map((b) => b.text || "").join("");
      const clean = raw.replace(/```json|```/g, "").trim();
      setParsed(JSON.parse(clean));
      setStatus("confirm");
    } catch (e) {
      setErrorMsg("Não consegui entender a tarefa. Tenta de novo ou digita abaixo.");
      setStatus("error");
    }
  };

  const confirm = () => {
    if (!parsed) return;
    if (kind === "expense") {
      if (parsed.type === "despesa" && parsed.category && !categories.includes(parsed.category)) addCategory(parsed.category);
      addEntry(parsed.desc, parsed.value, parsed.type, parsed.category);
    } else if (kind === "task") {
      addTask(parsed.text, parsed.date, parsed.time, "media", false);
    } else if (kind === "note") {
      saveNote(parsed.text, "", null);
    }
    reset();
  };

  const reset = () => { setStatus("idle"); setTranscript(""); setParsed(null); setErrorMsg(""); setTypedFallback(""); };

  const submitTyped = () => {
    if (!typedFallback.trim()) return;
    setTranscript(typedFallback);
    route(typedFallback);
  };

  return (
    <>
      <button
        onClick={start}
        style={{ background: COLORS.ink, color: COLORS.card, boxShadow: "0 6px 16px rgba(58,50,38,0.25)" }}
        className={`fixed bottom-5 right-5 w-14 h-14 rounded-full flex items-center justify-center z-40 ${status === "listening" ? "animate-pulse" : ""}`}
        title="Falar com o Zelo"
      >
        <Mic size={22} />
      </button>

      {status !== "idle" && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
          style={{ background: "rgba(58,50,38,0.35)" }}
          onClick={() => status !== "thinking" && reset()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: COLORS.card, border: `1px solid ${COLORS.line}` }}
            className="rounded-2xl p-5 w-full max-w-sm"
          >
            {status === "listening" && (
              <div className="text-center">
                <p className="text-sm mb-2" style={{ color: COLORS.inkSoft }}>🎙️ Te escutando...</p>
                <p className="text-xs" style={{ color: COLORS.inkSoft }}>
                  "gasto com uber, 50, transporte"<br />
                  "pensamento... queria testar uma horta em casa"<br />
                  "incluir tarefa consulta no dia 10/09 às 14h"
                </p>
              </div>
            )}
            {status === "thinking" && (
              <p className="text-sm text-center flex items-center justify-center gap-2" style={{ color: COLORS.inkSoft }}>
                <Loader2 size={15} className="animate-spin" /> Entendendo o que você disse...
              </p>
            )}
            {(status === "unsupported" || status === "error") && (
              <div>
                <p className="text-sm mb-3" style={{ color: COLORS.danger }}>
                  {errorMsg || "Seu navegador não suporta entrada por voz aqui."}
                </p>
                <p className="text-xs mb-1.5" style={{ color: COLORS.inkSoft }}>Ou digite o que você falaria:</p>
                <div className="flex gap-2">
                  <TextInput
                    value={typedFallback}
                    onChange={(e) => setTypedFallback(e.target.value)}
                    placeholder='ex: "gasto com uber, 50, transporte"'
                    onKeyDown={(e) => e.key === "Enter" && submitTyped()}
                  />
                  <button onClick={submitTyped} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center shrink-0">
                    <Send size={15} />
                  </button>
                </div>
              </div>
            )}
            {status === "confirm" && parsed && kind === "expense" && (
              <div>
                <p className="text-xs mb-1 font-semibold uppercase tracking-wide" style={{ color: COLORS.roseDark }}>Gasto/receita</p>
                <p className="text-xs mb-3 italic" style={{ color: COLORS.inkSoft }}>Você disse: "{transcript}"</p>
                <div className="flex flex-col gap-2">
                  <TextInput value={parsed.desc || ""} onChange={(e) => setParsed({ ...parsed, desc: e.target.value })} />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={parsed.value}
                      onChange={(e) => setParsed({ ...parsed, value: e.target.value })}
                      style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
                      className="rounded-lg px-2 py-2 text-sm outline-none w-24"
                    />
                    <select
                      value={parsed.type}
                      onChange={(e) => setParsed({ ...parsed, type: e.target.value })}
                      style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
                      className="rounded-lg px-2 py-2 text-sm outline-none"
                    >
                      <option value="despesa">Despesa</option>
                      <option value="receita">Receita</option>
                    </select>
                    <TextInput value={parsed.category || ""} onChange={(e) => setParsed({ ...parsed, category: e.target.value })} placeholder="categoria" />
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={reset} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft }} className="flex-1 rounded-lg py-2 text-sm">Cancelar</button>
                  <button onClick={confirm} style={{ background: COLORS.sage, color: "white" }} className="flex-1 rounded-lg py-2 text-sm font-medium">Adicionar</button>
                </div>
              </div>
            )}
            {status === "confirm" && parsed && kind === "task" && (
              <div>
                <p className="text-xs mb-1 font-semibold uppercase tracking-wide" style={{ color: COLORS.roseDark }}>Nova tarefa</p>
                <p className="text-xs mb-3 italic" style={{ color: COLORS.inkSoft }}>Você disse: "{transcript}"</p>
                <div className="flex flex-col gap-2">
                  <TextInput value={parsed.text || ""} onChange={(e) => setParsed({ ...parsed, text: e.target.value })} />
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={parsed.date || ""}
                      onChange={(e) => setParsed({ ...parsed, date: e.target.value })}
                      style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
                      className="rounded-lg px-2 py-2 text-sm outline-none flex-1"
                    />
                    <input
                      type="time"
                      value={parsed.time || ""}
                      onChange={(e) => setParsed({ ...parsed, time: e.target.value })}
                      style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
                      className="rounded-lg px-2 py-2 text-sm outline-none w-24"
                    />
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={reset} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft }} className="flex-1 rounded-lg py-2 text-sm">Cancelar</button>
                  <button onClick={confirm} style={{ background: COLORS.sage, color: "white" }} className="flex-1 rounded-lg py-2 text-sm font-medium">Criar tarefa</button>
                </div>
              </div>
            )}
            {status === "confirm" && parsed && kind === "note" && (
              <div>
                <p className="text-xs mb-1 font-semibold uppercase tracking-wide" style={{ color: COLORS.roseDark }}>Novo pensamento</p>
                <textarea
                  value={parsed.text || ""}
                  onChange={(e) => setParsed({ ...parsed, text: e.target.value })}
                  rows={4}
                  style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
                  className="rounded-lg px-3 py-2 text-sm outline-none w-full resize-none"
                />
                <div className="flex gap-2 mt-4">
                  <button onClick={reset} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft }} className="flex-1 rounded-lg py-2 text-sm">Cancelar</button>
                  <button onClick={confirm} style={{ background: COLORS.sage, color: "white" }} className="flex-1 rounded-lg py-2 text-sm font-medium">Guardar</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function DrawingPad({ onSave }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState(COLORS.ink);
  const [caption, setCaption] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = canvas.offsetWidth;
      canvas.height = 320;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = COLORS.cardAlt;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
  }, [open]);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const start = (e) => {
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };
  const move = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = getPos(e);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const end = () => { drawingRef.current = false; };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = COLORS.cardAlt;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const save = () => {
    const dataUrl = canvasRef.current.toDataURL("image/png");
    onSave(caption, dataUrl);
    clear();
    setCaption("");
    setOpen(false);
  };

  const palette = [COLORS.ink, COLORS.rose, COLORS.sage, COLORS.butter];

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        style={{ border: `1px dashed ${COLORS.line}`, color: COLORS.inkSoft }}
        className="flex items-center gap-2 px-4 py-3 rounded-lg text-sm w-full justify-center mb-5"
      >
        <PenTool size={15} /> Desenhar uma ideia à mão
      </button>
    );
  }

  return (
    <div style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }} className="rounded-xl p-3 mb-5">
      <canvas
        ref={canvasRef}
        className="w-full rounded-lg touch-none"
        style={{ border: `1px solid ${COLORS.line}`, height: 320 }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
      />
      <div className="flex items-center gap-2 mt-2">
        {palette.map((c) => (
          <button
            key={c}
            onClick={() => setColor(c)}
            style={{ background: c, border: color === c ? `2px solid ${COLORS.ink}` : "1px solid transparent" }}
            className="w-6 h-6 rounded-full"
          />
        ))}
        <button onClick={clear} style={{ color: COLORS.inkSoft }} className="text-xs ml-2 underline">limpar</button>
      </div>
      <div className="mt-2">
        <TextInput placeholder="Uma legenda pra essa ideia (opcional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
      </div>
      <div className="flex gap-2 mt-2">
        <button onClick={() => setOpen(false)} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft }} className="flex-1 rounded-lg py-2 text-sm">Cancelar</button>
        <button onClick={save} style={{ background: COLORS.sage, color: "white" }} className="flex-1 rounded-lg py-2 text-sm font-medium">Guardar desenho</button>
      </div>
    </div>
  );
}

function AllergyForm({ onAdd }) {
  const [text, setText] = useState("");
  const submit = () => { onAdd(text); setText(""); };
  return (
    <div className="flex gap-2">
      <TextInput placeholder="ex: Dipirona, Amendoim, Lactose..." value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center"><Plus size={16} /></button>
    </div>
  );
}

function RoutineForm({ onAdd }) {
  const [text, setText] = useState("");
  const [time, setTime] = useState("");
  const [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);

  const toggleDay = (d) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  const submit = () => {
    if (days.length === 0) return;
    onAdd(text, time, days);
    setText("");
    setTime("");
    setDays([0, 1, 2, 3, 4, 5, 6]);
  };

  return (
    <div>
      <div className="flex gap-2">
        <TextInput placeholder="ex: Tomar água, alongar, revisar agenda..." value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none w-28" />
        <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center"><Plus size={16} /></button>
      </div>
      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
        <span className="text-xs mr-1" style={{ color: COLORS.inkSoft }}>Repete:</span>
        {WEEKDAY_LABELS.map((label, i) => {
          const active = days.includes(i);
          return (
            <button
              key={i}
              onClick={() => toggleDay(i)}
              style={{
                background: active ? COLORS.sage : COLORS.cardAlt,
                color: active ? "white" : COLORS.inkSoft,
                border: `1px solid ${active ? COLORS.sage : COLORS.line}`,
              }}
              className="text-xs w-8 h-7 rounded-md"
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TaskForm({ onAdd }) {
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState("media");
  const submit = () => {
    onAdd(text, due, dueTime, priority, true);
    setText(""); setDue(""); setDueTime(""); setPriority("media");
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex-1"><TextInput placeholder="O que precisa ser feito?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none" />
        <input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none w-24" />
        <select value={priority} onChange={(e) => setPriority(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none">
          <option value="baixa">Baixa</option>
          <option value="media">Média</option>
          <option value="alta">Alta</option>
        </select>
        <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center justify-center"><Plus size={16} /></button>
      </div>
      <p className="text-xs" style={{ color: COLORS.inkSoft }}>
        🔔 Alertas até você concluir — baixa: {CADENCE_TEXT.baixa} (9h) · média: {CADENCE_TEXT.media} · alta: {CADENCE_TEXT.alta} (das 7h às 21h).
      </p>
    </div>
  );
}

function EntryForm({ onAdd, categories }) {
  const [desc, setDesc] = useState("");
  const [value, setValue] = useState("");
  const [type, setType] = useState("despesa");
  const [category, setCategory] = useState(categories?.[0] || "");
  const submit = () => { onAdd(desc, value, type, category); setDesc(""); setValue(""); };
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <div className="flex-1"><TextInput placeholder="Descrição (ex: mercado, salário...)" value={desc} onChange={(e) => setDesc(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
      <input type="number" placeholder="Valor" value={value} onChange={(e) => setValue(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none w-28" />
      <select value={type} onChange={(e) => setType(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none">
        <option value="despesa">Despesa</option>
        <option value="receita">Receita</option>
      </select>
      {type === "despesa" && (
        <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none">
          {(categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
          {(!categories || categories.length === 0) && <option value="Outros">Outros</option>}
        </select>
      )}
      <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center justify-center"><Plus size={16} /></button>
    </div>
  );
}

function CategoryForm({ onAdd }) {
  const [text, setText] = useState("");
  const submit = () => { onAdd(text); setText(""); };
  return (
    <div className="flex gap-2">
      <TextInput placeholder="Nova categoria (ex: Transporte)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center"><Plus size={16} /></button>
    </div>
  );
}

function GoalForm({ onAdd }) {
  const [text, setText] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  const [deadline, setDeadline] = useState("");
  const submit = () => { onAdd(text, target, unit, deadline); setText(""); setTarget(""); setUnit(""); setDeadline(""); };
  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <div className="flex-1"><TextInput placeholder="Meta (ex: Ler livros, Poupar, Correr km)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
      <input type="number" placeholder="Alvo" value={target} onChange={(e) => setTarget(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none w-20" />
      <input placeholder="unid." value={unit} onChange={(e) => setUnit(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none w-20" />
      <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }} className="rounded-lg px-2 py-2 text-sm outline-none" />
      <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center justify-center"><Plus size={16} /></button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SAÚDE — clima e frio (Open-Meteo, gratuito e sem chave) e remédios  */
/* ------------------------------------------------------------------ */
const WEATHER_TTL = 3 * 3600000; // atualiza a previsão a cada 3h

async function geocodeCity(name) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=pt&format=json`);
  if (!r.ok) throw new Error("geocode");
  const j = await r.json();
  const g = j.results && j.results[0];
  if (!g) throw new Error("not_found");
  return { city: [g.name, g.admin1].filter(Boolean).join(", "), lat: g.latitude, lon: g.longitude };
}

async function fetchWeather(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    "&current=temperature_2m,apparent_temperature&hourly=temperature_2m" +
    "&daily=temperature_2m_min,temperature_2m_max&timezone=auto&forecast_days=3";
  const r = await fetch(url);
  if (!r.ok) throw new Error("weather");
  const j = await r.json();
  return {
    fetchedAt: Date.now(),
    temp: j.current.temperature_2m,
    feels: j.current.apparent_temperature,
    today: { min: j.daily.temperature_2m_min[0], max: j.daily.temperature_2m_max[0] },
    tomorrow: { min: j.daily.temperature_2m_min[1], max: j.daily.temperature_2m_max[1] },
    hourly: j.hourly.time.map((t, i) => ({ t, temp: j.hourly.temperature_2m[i] })),
  };
}

const round = (n) => Math.round(Number(n));

// Procura, nas próximas 30h, a primeira hora abaixo do limite escolhido.
function coldForecast(cache, threshold, nowMs) {
  if (!cache || !cache.hourly) return null;
  const limit = Number(threshold);
  const upcoming = cache.hourly
    .map((h) => ({ at: new Date(h.t), temp: h.temp }))
    .filter((h) => h.at.getTime() > nowMs - 3600000 && h.at.getTime() <= nowMs + 30 * 3600000);
  if (upcoming.length === 0) return null;
  const min = Math.min(...upcoming.map((h) => h.temp));
  if (cache.temp < limit) {
    return { text: `Agora está fazendo ${round(cache.temp)}°C. Mínima prevista: ${round(min)}°C. Leve um agasalho.` };
  }
  const first = upcoming.find((h) => h.temp < limit);
  if (!first) return null;
  const todayIso = toISO(new Date(nowMs));
  const dayIso = toISO(first.at);
  const dayWord = dayIso === todayIso ? "Hoje" : dayIso === toISO(addDays(new Date(nowMs), 1)) ? "Amanhã" : fmtDate(dayIso);
  const hh = String(first.at.getHours()).padStart(2, "0");
  return { text: `${dayWord} às ${hh}h a temperatura cai para ${round(first.temp)}°C. Mínima prevista: ${round(min)}°C.` };
}

function WeatherSection({ weather, nowTick, busy, error, onSetCity, onClearCity, onRefresh, onThreshold }) {
  const [cityDraft, setCityDraft] = useState("");
  const c = weather.cache;
  const cold = coldForecast(c, weather.threshold, nowTick);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs uppercase tracking-wide" style={{ color: COLORS.inkSoft }}>Clima e frio</p>

      {weather.lat == null ? (
        <div className="flex gap-2">
          <TextInput
            placeholder="Sua cidade (ex: Curitiba)"
            value={cityDraft}
            onChange={(e) => setCityDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSetCity(cityDraft)}
          />
          <button onClick={() => onSetCity(cityDraft)} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 text-xs shrink-0">
            Salvar
          </button>
        </div>
      ) : (
        <div style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }} className="rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: COLORS.inkSoft }}>{weather.city || "Sua cidade"}</span>
            <div className="flex items-center gap-1">
              <button onClick={onRefresh} title="Atualizar" aria-label="Atualizar clima" className="p-1 rounded-md hover:bg-black/5" style={{ color: COLORS.inkSoft }}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              </button>
              <button onClick={onClearCity} className="text-[11px] underline" style={{ color: COLORS.inkSoft }}>trocar</button>
            </div>
          </div>
          {c ? (
            <>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="zelo-display text-4xl font-semibold">{round(c.temp)}°</span>
                <span className="text-sm" style={{ color: COLORS.inkSoft }}>sensação {round(c.feels)}°</span>
              </div>
              <p className="text-xs mt-1" style={{ color: COLORS.inkSoft }}>
                Hoje: mín {round(c.today.min)}° · máx {round(c.today.max)}° | Amanhã: mín {round(c.tomorrow.min)}° · máx {round(c.tomorrow.max)}°
              </p>
            </>
          ) : (
            <p className="text-sm mt-1" style={{ color: COLORS.inkSoft }}>{busy ? "Buscando a previsão..." : "Sem previsão ainda."}</p>
          )}
        </div>
      )}
      {error && <p className="text-xs" style={{ color: COLORS.danger }}>{error}</p>}

      <label className="flex items-center gap-2 text-sm">
        Avisar quando ficar abaixo de
        <input
          type="number"
          defaultValue={weather.threshold}
          onBlur={(e) => onThreshold(e.target.value)}
          style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
          className="w-14 rounded-md px-2 py-1 text-sm text-center outline-none"
        />
        °C
      </label>

      {cold && (
        <div style={{ background: "#E2E8EC", borderLeft: "4px solid #8FA3B0" }} className="rounded-lg px-3 py-2.5">
          <p className="text-sm font-semibold" style={{ color: "#3F5563" }}>Frio chegando</p>
          <p className="text-sm" style={{ color: COLORS.ink }}>{cold.text}</p>
        </div>
      )}
    </div>
  );
}

function parseTimes(text) {
  const found = (text.match(/\d{1,2}[:h]\d{2}|\d{1,2}h/g) || []).map((t) => {
    const [h, m] = t.replace("h", ":").split(":");
    const hh = Math.min(23, Number(h));
    const mm = Math.min(59, Number(m || 0));
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  });
  return [...new Set(found)].sort();
}

function MedForm({ onAdd, onCancel }) {
  const [medName, setMedName] = useState("");
  const [timesText, setTimesText] = useState("");
  const [withFood, setWithFood] = useState(false);
  const [remindBefore, setRemindBefore] = useState(30);
  const times = parseTimes(timesText);
  const submit = () => {
    if (!medName.trim() || times.length === 0) return;
    onAdd({ name: medName, times, withFood, remindBefore });
    onCancel();
  };
  return (
    <div style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }} className="rounded-xl p-3 flex flex-col gap-2">
      <TextInput placeholder="Nome do remédio" value={medName} onChange={(e) => setMedName(e.target.value)} />
      <TextInput placeholder="Horários (ex: 08:00, 20:00)" value={timesText} onChange={(e) => setTimesText(e.target.value)} />
      {timesText && (
        <p className="text-xs" style={{ color: COLORS.inkSoft }}>
          {times.length ? `Doses: ${times.join(" · ")}` : "Não entendi os horários. Use o formato 08:00, 20:00."}
        </p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={withFood} onChange={(e) => setWithFood(e.target.checked)} />
        Tomar com alimento
      </label>
      {withFood && (
        <label className="flex items-center gap-2 text-sm">
          Avisar para comer
          <input
            type="number"
            value={remindBefore}
            onChange={(e) => setRemindBefore(e.target.value)}
            style={{ background: COLORS.card, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
            className="w-14 rounded-md px-2 py-1 text-sm text-center outline-none"
          />
          min antes
        </label>
      )}
      <div className="flex gap-2 mt-1">
        <button onClick={onCancel} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft }} className="flex-1 rounded-lg py-2 text-sm">Cancelar</button>
        <button onClick={submit} style={{ background: COLORS.sage, color: "white" }} className="flex-1 rounded-lg py-2 text-sm font-medium">Salvar remédio</button>
      </div>
    </div>
  );
}

function MedsSection({ meds, today, onAdd, onToggle, onDelete }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wide" style={{ color: COLORS.inkSoft }}>Meus remédios</p>
        {!adding && (
          <button onClick={() => setAdding(true)} className="text-sm font-medium px-2 py-1 rounded-md hover:bg-black/5" style={{ color: COLORS.ink }}>
            + adicionar
          </button>
        )}
      </div>
      {adding && <MedForm onAdd={onAdd} onCancel={() => setAdding(false)} />}
      {meds.length === 0 && !adding && <EmptyState text="Nenhum remédio cadastrado. Toque em + adicionar." />}
      {meds.map((m) => {
        const taken = (m.taken && m.taken[today]) || [];
        return (
          <div key={m.id} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }} className="rounded-xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-base font-medium">{m.name}</p>
                <p className="text-xs" style={{ color: COLORS.inkSoft }}>
                  {m.withFood ? `com alimento · aviso ${m.remindBefore} min antes` : "sem restrição de alimento"}
                </p>
              </div>
              <IconBtn onClick={() => onDelete(m.id)} title="Remover" danger>
                <Trash2 size={14} />
              </IconBtn>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {(m.times || []).map((t) => {
                const done = taken.includes(t);
                return (
                  <button
                    key={t}
                    onClick={() => onToggle(m.id, t)}
                    style={{
                      background: done ? COLORS.sageBg : COLORS.card,
                      border: `1px solid ${done ? COLORS.sageDark : COLORS.line}`,
                      color: done ? COLORS.sageDark : COLORS.ink,
                    }}
                    className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-full"
                  >
                    {done ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                    {done ? `${t} tomado` : `${t} · marcar tomado`}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TDAH — tarefas em aberto, foco, captura rápida e humor do dia       */
/* ------------------------------------------------------------------ */
const dayDiff = (fromIso, toIso) => Math.round((new Date(toIso + "T00:00:00") - new Date(fromIso + "T00:00:00")) / 86400000);

function dueLabel(t, today) {
  if (!t.dueDate) return "sem prazo";
  const d = dayDiff(today, t.dueDate);
  const at = t.dueTime ? ` às ${t.dueTime}` : "";
  if (d < 0) return d === -1 ? "atrasada desde ontem" : `atrasada há ${-d} dias`;
  if (d === 0) return `vence hoje${at}`;
  if (d === 1) return `vence amanhã${at}`;
  return `vence em ${d} dias (${fmtDate(t.dueDate)})`;
}

function OpenTasksBoard({ tasks, today, onToggle, onFocus, onSeeAll }) {
  const open = tasks.filter((t) => !t.done);
  const prioOrder = { alta: 0, media: 1, baixa: 2 };
  const byUrgency = (a, b) =>
    (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
    (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99") ||
    (prioOrder[a.priority] ?? 1) - (prioOrder[b.priority] ?? 1);
  const groups = [
    { key: "late", title: "Atrasadas", color: COLORS.danger, items: open.filter((t) => t.dueDate && t.dueDate < today) },
    { key: "today", title: "Vencem hoje", color: COLORS.butterDark, items: open.filter((t) => t.dueDate === today) },
    { key: "soon", title: "Próximos dias", color: COLORS.ink, items: open.filter((t) => t.dueDate && t.dueDate > today && dayDiff(today, t.dueDate) <= 7) },
  ].map((g) => ({ ...g, items: [...g.items].sort(byUrgency) })).filter((g) => g.items.length > 0);
  const weekCount = groups.reduce((n, g) => n + g.items.length, 0);
  const laterCount = open.length - weekCount; // mais de 7 dias ou sem prazo

  return (
    <SectionCard>
      <div className="flex items-center justify-between mb-3 gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: COLORS.sageDark }}>Esta semana</p>
          <h3 className="zelo-display text-lg">Em aberto</h3>
          <p className="text-xs" style={{ color: COLORS.inkSoft }}>
            {weekCount === 0 ? "Nada pendente para os próximos 7 dias." : `${weekCount} ${weekCount === 1 ? "tarefa" : "tarefas"} até ${fmtDate(toISO(addDays(new Date(today + "T12:00:00"), 7)))}`}
          </p>
        </div>
        <button
          onClick={() => onFocus(null)}
          style={{ background: COLORS.ink, color: COLORS.card }}
          className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-full shrink-0"
        >
          <Timer size={15} /> Foco
        </button>
      </div>
      {weekCount === 0 && <EmptyState text="Semana tranquila por enquanto. Aproveita!" />}
      <div className="flex flex-col gap-4">
        {groups.map((g) => (
          <div key={g.key}>
            <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: g.color }}>
              {g.title} · {g.items.length}
            </p>
            <div className="flex flex-col gap-1.5">
              {g.items.map((t) => {
                const p = PRIORITIES[t.priority] || PRIORITIES.media;
                return (
                  <div
                    key={t.id}
                    style={{ background: g.key === "late" ? COLORS.dangerBg : COLORS.cardAlt, border: `1px solid ${g.key === "late" ? COLORS.danger + "55" : COLORS.line}` }}
                    className="flex items-center gap-2 rounded-lg px-3 py-2"
                  >
                    <button onClick={() => onToggle(t.id)} aria-label={`Concluir ${t.text}`} className="shrink-0">
                      <Circle size={19} style={{ color: COLORS.inkSoft }} />
                    </button>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm truncate">{t.text}</span>
                      <span className="flex items-center gap-1.5 text-xs" style={{ color: g.key === "late" ? COLORS.danger : COLORS.inkSoft }}>
                        <span style={{ width: 7, height: 7, borderRadius: 99, background: p.color, display: "inline-block" }} />
                        {p.label} · {dueLabel(t, today)}
                      </span>
                    </span>
                    <button
                      onClick={() => onFocus(t)}
                      title="Foco nesta tarefa"
                      style={{ border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
                      className="flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full shrink-0"
                    >
                      <Timer size={13} /> Foco
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {laterCount > 0 && (
        <button onClick={onSeeAll} className="text-xs mt-3 underline" style={{ color: COLORS.inkSoft }}>
          + {laterCount} {laterCount === 1 ? "tarefa" : "tarefas"} mais pra frente ou sem prazo · ver todas
        </button>
      )}
    </SectionCard>
  );
}

const FOCUS_PRESETS = [10, 25, 45];

function FocusMode({ task, onFinish, onClose }) {
  const [minutes, setMinutes] = useState(25);
  const [label, setLabel] = useState(task.text || "");
  const [endAt, setEndAt] = useState(null);   // quando está rodando
  const [pausedLeft, setPausedLeft] = useState(null); // segundos restantes quando pausado
  const [total, setTotal] = useState(25 * 60);
  const [, setTick] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!endAt) return;
    const id = setInterval(() => {
      setTick((x) => x + 1);
      if (Date.now() >= endAt) {
        setEndAt(null);
        setPausedLeft(null);
        setFinished(true);
        try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) { /* sem vibração */ }
        showNativeAlert({ title: "Tempo de foco acabou", body: label || "Hora de ver como foi.", tag: "focus", actions: [{ action: "close", title: "Ver" }] });
      }
    }, 500);
    return () => clearInterval(id);
  }, [endAt, label]);

  const running = !!endAt;
  const left = running ? Math.max(0, Math.round((endAt - Date.now()) / 1000)) : pausedLeft ?? minutes * 60;
  const pct = total > 0 ? left / total : 0;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const started = running || pausedLeft != null;

  const start = (mins) => {
    const secs = Math.max(1, Math.round((mins ?? minutes) * 60));
    setTotal(secs);
    setPausedLeft(null);
    setFinished(false);
    setEndAt(Date.now() + secs * 1000);
  };
  const pause = () => { setPausedLeft(left); setEndAt(null); };
  const resume = () => { setEndAt(Date.now() + left * 1000); setPausedLeft(null); };

  const R = 88;
  const C = 2 * Math.PI * R;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 70, background: COLORS.bg }} className="flex flex-col items-center justify-center p-6 overflow-auto">
      <button onClick={onClose} aria-label="Fechar foco" className="absolute top-4 right-4 p-2 rounded-full hover:bg-black/5" style={{ color: COLORS.inkSoft }}>
        <X size={22} />
      </button>
      <p className="text-xs uppercase tracking-wide mb-2" style={{ color: COLORS.sageDark }}>Modo foco</p>
      {task.id ? (
        <h2 className="zelo-display text-2xl text-center mb-6 max-w-md">{task.text}</h2>
      ) : (
        <div className="w-full max-w-sm mb-6">
          <TextInput placeholder="No que você vai focar?" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
      )}

      <div style={{ position: "relative", width: 200, height: 200 }} className="mb-6">
        <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r={R} fill="none" stroke={COLORS.line} strokeWidth="10" />
          <circle
            cx="100" cy="100" r={R} fill="none" stroke={finished ? COLORS.butter : COLORS.sage} strokeWidth="10" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 100 100)"
            style={{ transition: "stroke-dashoffset 0.5s linear" }}
          />
        </svg>
        <div style={{ position: "absolute", inset: 0 }} className="flex flex-col items-center justify-center">
          <span className="zelo-display text-5xl font-semibold" style={{ fontVariantNumeric: "tabular-nums" }}>{mm}:{ss}</span>
          <span className="text-xs" style={{ color: COLORS.inkSoft }}>{finished ? "acabou!" : running ? "focando..." : started ? "pausado" : "pronto?"}</span>
        </div>
      </div>

      {finished ? (
        <div className="w-full max-w-sm flex flex-col gap-2">
          <p className="text-center text-base font-medium mb-1">Terminou?</p>
          {task.id && (
            <button onClick={() => onFinish(task.id)} style={{ background: COLORS.sage, color: "white" }} className="rounded-xl py-3 font-semibold flex items-center justify-center gap-2">
              <CheckCircle2 size={18} /> Feito! Concluir tarefa
            </button>
          )}
          <button onClick={() => start(10)} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-xl py-3 font-medium">
            Mais 10 minutos
          </button>
          <button onClick={onClose} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.inkSoft }} className="rounded-xl py-3 text-sm">
            Parar por agora
          </button>
        </div>
      ) : !started ? (
        <div className="w-full max-w-sm flex flex-col gap-3">
          <div className="flex gap-2">
            {FOCUS_PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => setMinutes(m)}
                style={{ background: minutes === m ? COLORS.ink : COLORS.card, color: minutes === m ? COLORS.card : COLORS.ink, border: `1px solid ${COLORS.line}` }}
                className="flex-1 rounded-xl py-2.5 text-sm font-medium"
              >
                {m} min
              </button>
            ))}
          </div>
          <label className="flex items-center justify-center gap-2 text-sm">
            Ou escolha:
            <input
              type="number" min="1" max="240" value={minutes}
              onChange={(e) => setMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))}
              style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}`, color: COLORS.ink }}
              className="w-16 rounded-md px-2 py-1.5 text-center outline-none"
            />
            minutos
          </label>
          <button onClick={() => start()} style={{ background: COLORS.sage, color: "white" }} className="rounded-xl py-3.5 font-semibold flex items-center justify-center gap-2">
            <Play size={18} /> Começar
          </button>
        </div>
      ) : (
        <div className="w-full max-w-sm flex gap-2">
          {running ? (
            <button onClick={pause} style={{ background: COLORS.ink, color: COLORS.card }} className="flex-1 rounded-xl py-3 font-medium flex items-center justify-center gap-2">
              <Pause size={17} /> Pausar
            </button>
          ) : (
            <button onClick={resume} style={{ background: COLORS.sage, color: "white" }} className="flex-1 rounded-xl py-3 font-medium flex items-center justify-center gap-2">
              <Play size={17} /> Continuar
            </button>
          )}
          {task.id && (
            <button onClick={() => onFinish(task.id)} style={{ border: `1px solid ${COLORS.line}`, color: COLORS.sageDark }} className="flex-1 rounded-xl py-3 font-medium flex items-center justify-center gap-2">
              <CheckCircle2 size={17} /> Já terminei
            </button>
          )}
        </div>
      )}
      <p className="text-xs mt-6 text-center max-w-xs" style={{ color: COLORS.inkSoft }}>
        Uma coisa de cada vez. Se lembrar de outra coisa, joga na caixa de entrada depois.
      </p>
    </div>
  );
}

function getSpeechRecognition() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function InboxCard({ items, autoStart, onAutoStarted, onAdd, onToTask, onToNote, onDelete }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recRef = useRef(null);
  const cardRef = useRef(null);
  const supported = !!getSpeechRecognition();

  const listen = () => {
    const SR = getSpeechRecognition();
    if (!SR) { setError("Este navegador não tem reconhecimento de voz. Digite no campo abaixo."); return; }
    setError("");
    try {
      const rec = new SR();
      rec.lang = "pt-BR";
      rec.interimResults = true;
      rec.continuous = false;
      let finalText = "";
      rec.onresult = (e) => {
        let partial = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
          else partial += e.results[i][0].transcript;
        }
        setInterim(partial);
      };
      rec.onerror = (e) => {
        setError(e.error === "not-allowed" ? "Libere o microfone para o Zelo nas configurações do navegador." : "Não consegui ouvir. Toque no microfone e tente de novo.");
      };
      rec.onend = () => {
        setListening(false);
        setInterim("");
        if (finalText.trim()) onAdd(finalText);
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch (e) {
      setListening(false);
      setError("Toque no microfone para falar.");
    }
  };
  const stop = () => { try { recRef.current && recRef.current.stop(); } catch (e) { /* já parou */ } };

  useEffect(() => {
    if (!autoStart) return;
    onAutoStarted();
    if (cardRef.current) cardRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const submit = () => { onAdd(text); setText(""); };

  return (
    <div ref={cardRef}>
      <SectionCard>
        <div className="flex items-center justify-between mb-3 gap-2">
          <div>
            <h3 className="zelo-display text-lg flex items-center gap-2"><Inbox size={18} /> Caixa de entrada</h3>
            <p className="text-xs" style={{ color: COLORS.inkSoft }}>Lembrou de algo? Fala aqui e organiza depois.</p>
          </div>
          <button
            onClick={listening ? stop : listen}
            aria-label={listening ? "Parar de ouvir" : "Falar"}
            style={{ background: listening ? COLORS.danger : COLORS.rose, color: "white", width: 52, height: 52 }}
            className={`rounded-full flex items-center justify-center shrink-0 ${listening ? "animate-pulse" : ""}`}
          >
            <Mic size={22} />
          </button>
        </div>
        {listening && (
          <p className="text-sm mb-2" style={{ color: COLORS.roseDark }}>
            Ouvindo... {interim && <span style={{ color: COLORS.ink }}>“{interim}”</span>}
          </p>
        )}
        {error && <p className="text-xs mb-2" style={{ color: COLORS.danger }}>{error}</p>}
        <div className="flex gap-2">
          <TextInput
            placeholder={supported ? "Ou digite aqui..." : "Digite aqui o que lembrou..."}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
          <button onClick={submit} style={{ background: COLORS.ink, color: COLORS.card }} className="rounded-lg px-3 flex items-center shrink-0" aria-label="Guardar">
            <Plus size={16} />
          </button>
        </div>
        {items.length > 0 && (
          <div className="flex flex-col gap-2 mt-4">
            {items.map((it) => (
              <div key={it.id} style={{ background: COLORS.cardAlt, border: `1px solid ${COLORS.line}` }} className="rounded-lg px-3 py-2.5">
                <p className="text-sm mb-2">{it.text}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button onClick={() => onToTask(it, "alta")} style={{ background: COLORS.dangerBg, color: COLORS.danger }} className="text-xs px-2.5 py-1 rounded-full">Tarefa urgente</button>
                  <button onClick={() => onToTask(it, "media")} style={{ background: COLORS.butterBg, color: COLORS.butterDark }} className="text-xs px-2.5 py-1 rounded-full">Tarefa</button>
                  <button onClick={() => onToNote(it)} style={{ background: COLORS.sageBg, color: COLORS.sageDark }} className="text-xs px-2.5 py-1 rounded-full">Ideia</button>
                  <button onClick={() => onDelete(it.id)} style={{ color: COLORS.inkSoft }} className="text-xs px-2.5 py-1 rounded-full ml-auto">Apagar</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function MoodCard({ moods, today, onRecord, embedded }) {
  const [picked, setPicked] = useState(null);
  const [note, setNote] = useState("");
  const todayMood = moods[today];
  const now = new Date(today + "T12:00:00");
  const y = now.getFullYear();
  const m = now.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const monthName = now.toLocaleDateString("pt-BR", { month: "long" });
  const chart = Array.from({ length: daysInMonth }, (_, i) => {
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
    const md = moods[iso];
    return { dia: i + 1, valor: md ? md.score : 0, note: md ? md.note : "" };
  });
  const answered = chart.filter((d) => d.valor > 0);
  const avg = answered.length ? answered.reduce((s, d) => s + d.valor, 0) / answered.length : null;
  const avgLevel = avg ? MOOD_LEVELS[Math.round(avg) - 1] : null;

  const save = () => { if (picked) { onRecord(picked, note); setPicked(null); setNote(""); } };
  const Wrap = embedded ? "div" : SectionCard;

  return (
    <Wrap>
      <p className="text-xs uppercase tracking-wide mb-1" style={{ color: COLORS.inkSoft }}>Como você está?</p>
      <p className="text-xs mb-3" style={{ color: COLORS.inkSoft }}>
        {todayMood
          ? `Hoje você disse: ${MOOD_LEVELS[todayMood.score - 1].label.toLowerCase()}${todayMood.note ? ` · “${todayMood.note}”` : ""}. Pode mudar se quiser.`
          : `Todo dia às ${MOOD_HOUR}h eu te pergunto. Pode responder agora também.`}
      </p>
      <div className="flex justify-between gap-1">
        {MOOD_LEVELS.map((lv) => {
          const active = (picked || (todayMood && todayMood.score)) === lv.v;
          return (
            <button
              key={lv.v}
              onClick={() => setPicked(lv.v)}
              aria-label={lv.label}
              title={lv.label}
              style={{ border: `${active ? 2 : 1}px solid ${active ? lv.color : COLORS.line}`, color: lv.color, background: active ? COLORS.cardAlt : "transparent" }}
              className="flex-1 flex flex-col items-center gap-1 rounded-xl py-2"
            >
              <lv.Icon size={24} />
              <span className="text-[10px]" style={{ color: COLORS.inkSoft }}>{lv.label}</span>
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="flex gap-2 mt-3">
          <TextInput placeholder="Quer contar mais? (opcional)" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
          <button onClick={save} style={{ background: COLORS.sage, color: "white" }} className="rounded-lg px-3 text-sm font-medium shrink-0">Salvar</button>
        </div>
      )}

      <div style={{ borderTop: `1px solid ${COLORS.line}` }} className="mt-4 pt-4">
        <div className="flex items-baseline justify-between mb-2">
          <p className="text-xs uppercase tracking-wide" style={{ color: COLORS.inkSoft }}>Seu {monthName}</p>
          {avgLevel && <p className="text-xs" style={{ color: COLORS.inkSoft }}>média: <span style={{ color: avgLevel.color, fontWeight: 600 }}>{avgLevel.label.toLowerCase()}</span> · {answered.length} {answered.length === 1 ? "dia" : "dias"}</p>}
        </div>
        {answered.length === 0 ? (
          <EmptyState text="O gráfico aparece quando você começar a responder." />
        ) : (
          <div style={{ width: "100%", height: 160 }}>
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={COLORS.line} />
                <XAxis dataKey="dia" tick={{ fontSize: 10, fill: COLORS.inkSoft }} interval={4} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 5]} ticks={[1, 3, 5]} tick={{ fontSize: 10, fill: COLORS.inkSoft }} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(58,50,38,0.05)" }}
                  formatter={(v, _n, item) => [v ? `${MOOD_LEVELS[v - 1].label}${item.payload.note ? ` · ${item.payload.note}` : ""}` : "sem resposta", ""]}
                  labelFormatter={(d) => `Dia ${d}`}
                />
                <Bar dataKey="valor" radius={[3, 3, 0, 0]}>
                  {chart.map((d) => <Cell key={d.dia} fill={d.valor ? MOOD_LEVELS[d.valor - 1].color : "transparent"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Wrap>
  );
}

function MonthGoalCard({ goals, monthGoal, today, onBump, onChoose }) {
  const month = today.slice(0, 7);
  const pinned = monthGoal && monthGoal.month === month ? goals.find((g) => g.id === monthGoal.goalId) : null;
  // sem meta escolhida: usa a meta com prazo neste mês que ainda não foi concluída
  const fallback = [...goals]
    .filter((g) => g.deadline && g.deadline.slice(0, 7) === month && g.current < g.target)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const g = pinned || fallback;

  const d = new Date(today + "T12:00:00");
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const daysLeft = lastDay - d.getDate() + 1; // contando hoje
  const monthName = d.toLocaleDateString("pt-BR", { month: "long" });

  return (
    <SectionCard>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: COLORS.butterDark }}>Este mês</p>
          <h3 className="zelo-display text-lg">Meta de {monthName}</h3>
        </div>
        <button onClick={onChoose} className="text-xs underline shrink-0 mt-1" style={{ color: COLORS.inkSoft }}>
          {g ? "trocar" : "escolher"}
        </button>
      </div>
      {!g ? (
        <div className="flex flex-col items-start gap-2 py-2">
          <p className="text-sm" style={{ color: COLORS.inkSoft }}>Você ainda não escolheu a meta do mês. Uma meta só, pra guiar o que fazer em cada dia.</p>
          <button onClick={onChoose} style={{ background: COLORS.ink, color: COLORS.card }} className="text-sm font-medium px-3 py-2 rounded-full flex items-center gap-1.5">
            <Target size={14} /> Escolher na aba Metas
          </button>
        </div>
      ) : (() => {
        const pct = Math.min(100, Math.round((g.current / g.target) * 100));
        const remaining = Math.max(0, g.target - g.current);
        const perDay = remaining / daysLeft;
        const unit = g.unit ? ` ${g.unit.trim()}` : "";
        const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
        return (
          <>
            <p className="text-base font-medium flex items-center gap-1.5">
              {pct >= 100 && <Sparkles size={15} style={{ color: COLORS.butterDark }} />}
              {g.text}
            </p>
            <div style={{ background: COLORS.line }} className="h-3 rounded-full overflow-hidden mt-2">
              <div style={{ width: `${pct}%`, background: pct >= 100 ? COLORS.butter : COLORS.sage, height: "100%" }} className="rounded-full" />
            </div>
            <div className="flex items-center justify-between mt-2 gap-2">
              <span className="text-sm" style={{ color: COLORS.inkSoft }}>
                {g.current}{unit} de {g.target}{unit} ({pct}%)
              </span>
              <span className="flex gap-1.5">
                <button onClick={() => onBump(g.id, -1)} aria-label="Diminuir" style={{ border: `1px solid ${COLORS.line}` }} className="w-8 h-8 rounded-md">−</button>
                <button onClick={() => onBump(g.id, 1)} aria-label="Aumentar" style={{ border: `1px solid ${COLORS.line}` }} className="w-8 h-8 rounded-md">+</button>
              </span>
            </div>
            <p className="text-xs mt-2" style={{ color: pct >= 100 ? COLORS.butterDark : COLORS.ink }}>
              {pct >= 100
                ? "Meta batida! Que orgulho."
                : `Faltam ${fmt(remaining)}${unit} e ${daysLeft} ${daysLeft === 1 ? "dia" : "dias"} no mês: cerca de ${fmt(Math.ceil(perDay * 10) / 10)}${unit} por dia.`}
            </p>
          </>
        );
      })()}
    </SectionCard>
  );
}
