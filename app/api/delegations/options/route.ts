import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { DELEGATION_EXCLUDED_WORKFLOW_CODES } from "@/lib/workflow/delegation";
import { getUserAccess } from "@/lib/auth/access";

// GET /api/delegations/options — vekalet formu seçenekleri. Faz B / B2.
//   workflows: vekalete açık belge türleri = aktif süreçler − İK onay formları (REBV-51)
//   employees: vekil adayları = ACTIVE + uygulama hesabı olan çalışanlar (kendisi hariç)
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const appUser = await getUserAccess(supabase);

    if (!appUser?.employee_id) {
      return NextResponse.json({ error: "User not linked to employee" }, { status: 400 });
    }

    const [{ data: workflows }, { data: linkedUsers }, { data: employees }] = await Promise.all([
      supabase
        .from("workflow_definitions")
        .select("id, code, name")
        .not("code", "in", `(${DELEGATION_EXCLUDED_WORKFLOW_CODES.join(",")})`)
        .eq("is_active", true)
        .order("name"),
      supabase.from("app_users").select("employee_id").not("employee_id", "is", null),
      supabase
        .from("employees")
        .select(`
          id,
          first_name,
          last_name,
          employee_positions(
            is_primary,
            end_date,
            position:positions(title)
          )
        `)
        .eq("status", "ACTIVE")
        .eq("is_system", false) // sistem hesabı vekil olamaz
        .order("first_name")
        .order("last_name"),
    ]);

    const linked = new Set((linkedUsers ?? []).map((u) => u.employee_id as string));

    const candidates = (employees ?? [])
      .filter((e) => linked.has(e.id) && e.id !== appUser.employee_id)
      .map((e) => {
        const positions = (e.employee_positions ?? []) as Array<{
          is_primary: boolean;
          end_date: string | null;
          position: { title: string } | { title: string }[] | null;
        }>;
        const primary =
          positions.find((p) => p.is_primary && !p.end_date) ??
          positions.find((p) => !p.end_date) ??
          null;
        const pos = primary?.position;
        const title = Array.isArray(pos) ? pos[0]?.title : pos?.title;
        return {
          id: e.id,
          first_name: e.first_name,
          last_name: e.last_name,
          position_title: title ?? null,
        };
      });

    return NextResponse.json({
      workflows: workflows ?? [],
      employees: candidates,
      viewer_employee_id: appUser.employee_id,
      role: appUser.role,
    });
  } catch (err) {
    console.error("[delegations] options error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
