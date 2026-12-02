"use client";

import { useEffect, useState } from "react";
import { fetchWithSupabaseSession } from "@/lib/api/fetch-with-supabase-session";

/**
 * Editor de la tabla "Comparativa — Todo lo que incluye cada plan" de la web
 * pública (/publico#plans). Se guarda como JSON en alquiloya.site_settings
 * (key planes_comparativa) y plans.jsx lo lee; si no hay nada guardado, la web
 * muestra la tabla original (DEFAULT, igual a la que estaba fija en plans.jsx).
 * Ticket #900.
 */
const KEY = "planes_comparativa";

type Columna = { key: string; name: string; subtitle: string };
type Fila = { label: string; valores: string[] };
type Comparativa = { columnas: Columna[]; filas: Fila[] };

const DEFAULT: Comparativa = {
  columnas: [
    { key: "gratuito", name: "Gratuito", subtitle: "Dueño Directo" },
    { key: "basico", name: "Básico", subtitle: "Dueño · Pago Único" },
    { key: "starter", name: "Starter", subtitle: "Agente Independiente" },
    { key: "premium", name: "Premium", subtitle: "Inmobiliaria / Top Pro" },
  ],
  filas: [
    ["Precio mensual", "Gratis", "Gs. 49.000", "Gs. 149.000", "Gs. 399.000"],
    ["Vigencia del anuncio / plan", "30 días", "30 días (fijo)", "Recurrente", "Recurrente"],
    ["Capacidad de propiedades activas", "1", "1", "15", "50"],
    ["Fotos permitidas por inmueble", "5", "5", "10", "15"],
    ["Contacto directo a WhatsApp", "Sí", "Sí", "Sí", "Sí"],
    ["Prioridad en búsqueda", "—", "Máxima prioridad", "Sí", "Sí"],
    ["Impulsos gratis por mes", "—", "—", "3", "10"],
    ["Comprar impulsos extra", "—", "—", "Sí", "Sí"],
    ["Destacado (primer plano)", "—", "—", "Sí", "Sí"],
    ["Video Tour 360° + Link Redes", "—", "—", "Sí", "Sí"],
    ["Herramientas de marketing (Flyer + QR)", "—", "—", "Sí", "Sí"],
    ["Identidad propia en la plataforma", "—", "—", "—", "Sí"],
    ["CRM integrado con WhatsApp", "—", "—", "—", "Sí"],
    ["Soporte técnico especializado", "Básico", "Básico", "Sí", "Prioritario"],
  ].map(([label, ...valores]) => ({ label, valores })),
};

function normalizar(raw: unknown): Comparativa | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Comparativa>;
  if (!Array.isArray(r.columnas) || r.columnas.length !== 4 || !Array.isArray(r.filas)) return null;
  return {
    columnas: r.columnas.map((c, i) => ({
      key: String(c?.key ?? DEFAULT.columnas[i].key),
      name: String(c?.name ?? ""),
      subtitle: String(c?.subtitle ?? ""),
    })),
    filas: r.filas.map((f) => ({
      label: String(f?.label ?? ""),
      valores: [0, 1, 2, 3].map((i) => String(f?.valores?.[i] ?? "")),
    })),
  };
}

const clonar = (c: Comparativa): Comparativa => JSON.parse(JSON.stringify(c));

export default function ComparativaPlanesEditor() {
  const [data, setData] = useState<Comparativa>(clonar(DEFAULT));
  const [original, setOriginal] = useState<string>(JSON.stringify(DEFAULT));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchWithSupabaseSession(`/api/dashboard/alquiloya-site-settings/${KEY}`, { cache: "no-store" });
        const body = (await res.json().catch(() => ({}))) as { value?: string | null };
        let v: Comparativa | null = null;
        try {
          v = body.value ? normalizar(JSON.parse(body.value)) : null;
        } catch {}
        if (cancelled) return;
        const inicial = v ?? clonar(DEFAULT);
        setData(inicial);
        setOriginal(JSON.stringify(inicial));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = JSON.stringify(data) !== original;

  function setColumna(i: number, campo: "name" | "subtitle", valor: string) {
    setData((d) => {
      const n = clonar(d);
      n.columnas[i][campo] = valor;
      return n;
    });
  }
  function setLabel(fi: number, valor: string) {
    setData((d) => {
      const n = clonar(d);
      n.filas[fi].label = valor;
      return n;
    });
  }
  function setValor(fi: number, ci: number, valor: string) {
    setData((d) => {
      const n = clonar(d);
      n.filas[fi].valores[ci] = valor;
      return n;
    });
  }
  function agregarFila() {
    setData((d) => ({ ...clonar(d), filas: [...clonar(d).filas, { label: "", valores: ["—", "—", "—", "—"] }] }));
  }
  function borrarFila(fi: number) {
    setData((d) => {
      const n = clonar(d);
      n.filas.splice(fi, 1);
      return n;
    });
  }
  function moverFila(fi: number, delta: number) {
    setData((d) => {
      const n = clonar(d);
      const j = fi + delta;
      if (j < 0 || j >= n.filas.length) return d;
      [n.filas[fi], n.filas[j]] = [n.filas[j], n.filas[fi]];
      return n;
    });
  }

  async function guardar() {
    setSaving(true);
    setMsg(null);
    try {
      const limpio: Comparativa = {
        columnas: data.columnas.map((c) => ({ ...c, name: c.name.trim(), subtitle: c.subtitle.trim() })),
        filas: data.filas
          .map((f) => ({ label: f.label.trim(), valores: f.valores.map((v) => v.trim() || "—") }))
          .filter((f) => f.label),
      };
      const res = await fetchWithSupabaseSession(`/api/dashboard/alquiloya-site-settings/${KEY}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: JSON.stringify(limpio) }),
      });
      const body = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !body.success) throw new Error(body.error ?? `HTTP ${res.status}`);
      setData(limpio);
      setOriginal(JSON.stringify(limpio));
      setMsg({ tone: "ok", text: "Comparativa guardada. La web pública muestra el cambio al refrescar." });
    } catch (e) {
      setMsg({ tone: "err", text: e instanceof Error ? e.message : "Error al guardar" });
    } finally {
      setSaving(false);
    }
  }

  const input =
    "w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 focus:border-[#4FAEB2] focus:outline-none";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Comparativa — &quot;Todo lo que incluye cada plan&quot;</h2>
          <p className="mt-1 text-xs text-slate-500">
            Tabla que aparece debajo de los planes en la web pública. Podés editar, agregar, ordenar y eliminar
            características. Usá &quot;Sí&quot; o &quot;—&quot; para marcar si el plan la incluye.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setData(clonar(DEFAULT))}
            disabled={saving || loading}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Volver a la tabla original
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={saving || loading || !dirty}
            className="rounded-lg bg-[#4FAEB2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3F8E91] disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-slate-400">Cargando…</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
                <th className="p-2">Característica / beneficio</th>
                {data.columnas.map((c, i) => (
                  <th key={c.key} className="p-2">
                    <input className={input} value={c.name} onChange={(e) => setColumna(i, "name", e.target.value)} placeholder="Plan" />
                    <input
                      className={`${input} mt-1 text-xs`}
                      value={c.subtitle}
                      onChange={(e) => setColumna(i, "subtitle", e.target.value)}
                      placeholder="Subtítulo"
                    />
                  </th>
                ))}
                <th className="w-24 p-2" />
              </tr>
            </thead>
            <tbody>
              {data.filas.map((f, fi) => (
                <tr key={fi} className="border-t border-slate-100">
                  <td className="p-2">
                    <input className={input} value={f.label} onChange={(e) => setLabel(fi, e.target.value)} placeholder="Nueva característica" />
                  </td>
                  {f.valores.map((v, ci) => (
                    <td key={ci} className="p-2">
                      <input className={`${input} text-center`} value={v} onChange={(e) => setValor(fi, ci, e.target.value)} />
                    </td>
                  ))}
                  <td className="whitespace-nowrap p-2 text-right">
                    <button type="button" title="Subir" onClick={() => moverFila(fi, -1)} className="px-1.5 text-slate-500 hover:text-slate-800">↑</button>
                    <button type="button" title="Bajar" onClick={() => moverFila(fi, 1)} className="px-1.5 text-slate-500 hover:text-slate-800">↓</button>
                    <button type="button" title="Eliminar" onClick={() => borrarFila(fi)} className="px-1.5 text-rose-500 hover:text-rose-700">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            onClick={agregarFila}
            className="mt-3 rounded-lg border border-dashed border-[#4FAEB2] px-3 py-1.5 text-xs font-semibold text-[#3F8E91] hover:bg-[#4FAEB2]/10"
          >
            + Agregar característica
          </button>
        </div>
      )}

      {msg ? (
        <div
          className={`mt-3 rounded-lg px-3 py-2 text-xs ${
            msg.tone === "ok" ? "border border-emerald-200 bg-emerald-50 text-emerald-700" : "border border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {msg.text}
        </div>
      ) : null}
    </section>
  );
}
