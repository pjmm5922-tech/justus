// 알림 보내는 기능. Supabase → Edge Functions 에 "notify" 라는 이름으로 올립니다.
// 로그인한 사람만 부를 수 있고, 같은 공간의 상대방 폰에만 알림을 보냅니다.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// 열쇠는 처음 한 번 만들어 표에 넣어 두고 계속 쓴다. 사람이 열쇠를 만지지 않아도 된다.
async function keys() {
  const { data } = await admin.from("push_config").select("pub,priv").eq("id", 1).maybeSingle();
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  await admin.from("push_config").insert({ id: 1, pub: k.publicKey, priv: k.privateKey });
  const again = await admin.from("push_config").select("pub,priv").eq("id", 1).single();
  if (again.error) throw again.error;
  return again.data;
}

const TAGS = ["chat", "bucket", "record", "event", "memo"];
const PATHS: Record<string, string> = { chat: "chat", bucket: "bucket", record: "records", event: "cal", memo: "memos" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: auth } = await admin.auth.getUser(token);
    const user = auth?.user;
    if (!user) return json({ error: "signin" }, 401);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const k = await keys();

    if (action === "key") return json({ publicKey: k.pub });

    if (action === "subscribe") {
      const sub = body.sub;
      const endpoint = sub && typeof sub.endpoint === "string" ? sub.endpoint : "";
      if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !sub.keys?.p256dh || !sub.keys?.auth) return json({ error: "sub" }, 400);
      const { error } = await admin.from("push_subs").upsert({ endpoint, user_id: user.id, sub: { endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) } } });
      if (error) throw error;
      return json({ ok: true });
    }

    if (action === "unsubscribe") {
      await admin.from("push_subs").delete().eq("endpoint", String(body.endpoint || "")).eq("user_id", user.id);
      return json({ ok: true });
    }

    if (action === "send") {
      const { data: mine } = await admin.from("members").select("space_id,name").eq("user_id", user.id).maybeSingle();
      if (!mine) return json({ error: "space" }, 403);
      const { data: others } = await admin.from("members").select("user_id").eq("space_id", mine.space_id).neq("user_id", user.id);
      const ids = (others || []).map((o) => o.user_id);
      if (!ids.length) return json({ ok: true, sent: 0 });
      const { data: subs } = await admin.from("push_subs").select("endpoint,sub").in("user_id", ids);
      const kind = TAGS.includes(body.kind) ? body.kind : "chat";
      const payload = JSON.stringify({
        title: String(mine.name || "우리의기록").slice(0, 20),
        body: String(body.text || "새 소식이 있어요").slice(0, 120),
        tag: kind,
        path: PATHS[kind],
      });
      webpush.setVapidDetails("mailto:noreply@example.com", k.pub, k.priv);
      let sent = 0;
      for (const s of subs || []) {
        try {
          await webpush.sendNotification(s.sub, payload, { TTL: 60 * 60 * 24 });
          sent++;
        } catch (e) {
          // 폰에서 알림을 끄거나 앱을 지우면 주소가 죽는다. 그런 주소는 치운다.
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
        }
      }
      return json({ ok: true, sent });
    }

    return json({ error: "action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
});
