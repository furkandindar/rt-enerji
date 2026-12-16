"use client";

import { CalendarPlus, Laptop, FileCheck, ClipboardList, UsersRound, Banknote, Calculator, Clock, UserPlus, UserMinus, UserCheck, UserX, FileText, Stamp, MapPin, FilePenLine, Scale, ReceiptText, History, FileSignature, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useUser } from "@/lib/contexts/user-context";

interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
  // Boş bırakılırsa her zaman görünür.
  // Dolu ise kullanıcının bu kodlardan en az birine erişimi olmalı.
  workflowCodes?: string[];
  // Departman grubu başlığı — aynı group değerine sahip itemlar bir arada gösterilir.
  group?: string;
  // Özel "aktif mi?" kontrolü. Verilmezse default startsWith(url).
  // /approvals (Bekleyen Onaylar) ve /approvals/history (Onay Geçmişi) gibi
  // alt route'ların doğru ayrımı için gerekli.
  isActiveMatch?: (pathname: string) => boolean;
  // Yalnız birim kapsamı olana (Müdür veya requests.view_unit — access.is_unit_manager) gösterilir.
  unitManagerOnly?: boolean;
}

// Her zaman görünen bireysel süreçler
const personalItems: NavItem[] = [
  { title: "İzin Talebi", url: "/leave-requests/new", icon: CalendarPlus },
  { title: "Uzaktan Çalışma Talep Formu", url: "/remote-work/new", icon: Laptop },
  { title: "Maaş Avans Talebi",   url: "/salary-advance/new", icon: Banknote },
  { title: "Şehir İçi/Dışı Görev Formu",         url: "/travel-assignment/new", icon: MapPin },
  { title: "Talep Formu",         url: "/request-form/new",   icon: FileText },
  { title: "Kaşeli Belge Onayı",  url: "/stamp-approval/new", icon: Stamp },
  { title: "Olur Yazısı",        url: "/approval-letter/new", icon: FilePenLine },
  { title: "Mukayese Formu",     url: "/comparison-form/new", icon: Scale },
  { title: "Harcama Formu",      url: "/expense-form/new",    icon: ReceiptText },
];

// Departmana özel kısıtlı süreçler.
// URL'ler departmanın liste sayfasını gösterir; yeni form, liste sayfasındaki
// "Yeni …" butonundan açılır.
const departmentItems: NavItem[] = [
  { title: "Fazla Mesai Formu",    url: "/overtime",   icon: Clock,    workflowCodes: ["OVERTIME"],           group: "İnsan Kaynakları" },
  // isActiveMatch: "/onboarding" öneki "/onboarding-approval"ı da yakalamasın
  { title: "İşe Giriş Takip Formu", url: "/onboarding", icon: UserPlus, workflowCodes: ["EMPLOYEE_ONBOARDING"], group: "İnsan Kaynakları", isActiveMatch: (p) => p === "/onboarding" || p.startsWith("/onboarding/") },
  { title: "İşten Çıkış Takip Formu", url: "/separation", icon: UserMinus, workflowCodes: ["EMPLOYEE_SEPARATION"], group: "İnsan Kaynakları", isActiveMatch: (p) => p === "/separation" || p.startsWith("/separation/") },
  { title: "İşe Giriş Onay Formu", url: "/onboarding-approval", icon: UserCheck, workflowCodes: ["EMPLOYEE_ONBOARDING_APPROVAL"], group: "İnsan Kaynakları" },
  { title: "İşten Çıkış Onay Formu", url: "/separation-approval", icon: UserX, workflowCodes: ["EMPLOYEE_SEPARATION_APPROVAL"], group: "İnsan Kaynakları" },
  { title: "Onay Kapağı",           url: "/finance-approval-cover", icon: Banknote, workflowCodes: ["FINANCE_APPROVAL_COVER"], group: "Finans" },
  { title: "Onay Kapağı",           url: "/accounting-approval-cover", icon: Calculator, workflowCodes: ["ACCOUNTING_APPROVAL_COVER"], group: "Muhasebe" },
  // REBV-46: yalnız Hukuk Birimi açar (workflow_initiators)
  { title: "Sözleşme Kapağı",       url: "/contract-cover", icon: FileSignature, workflowCodes: ["CONTRACT_COVER"], group: "Hukuk" },
];

// Her zaman görünen takip ekranları
const trackingItems: NavItem[] = [
  { title: "Taleplerim",       url: "/my-requests",       icon: ClipboardList },
  {
    title: "Bekleyen Onaylar",
    url: "/approvals",
    icon: FileCheck,
    // /approvals ve /approvals/<uuid> için aktif; /approvals/history hariç.
    isActiveMatch: (p) =>
      p.startsWith("/approvals") && !p.startsWith("/approvals/history"),
  },
  { title: "Onay Geçmişi",     url: "/approvals/history", icon: History },
  { title: "Birimimin Talepleri", url: "/team-requests", icon: UsersRound, unitManagerOnly: true },
];

function NavItems({ items, pathname }: { items: NavItem[]; pathname: string }) {
  return (
    <>
      {items.map((item) => (
        <SidebarMenuItem key={item.title}>
          <SidebarMenuButton asChild isActive={item.isActiveMatch ? item.isActiveMatch(pathname) : pathname.startsWith(item.url)}>
            <Link href={item.url}>
              <item.icon />
              <span>{item.title}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </>
  );
}

export function NavWorkflow() {
  const pathname = usePathname();
  const { user, isUnitManager } = useUser();
  const visibleTrackingItems = trackingItems.filter((item) => !item.unitManagerOnly || isUnitManager);

  const availableCodes = user?.availableWorkflowCodes ?? [];

  // Kullanıcının erişimi olan departman item'larını bul
  const accessibleDepartmentItems = departmentItems.filter((item) =>
    item.workflowCodes?.some((code) => availableCodes.includes(code))
  );

  // Erişilebilir departman gruplarını belirle (başlıklar için)
  const departmentGroups = [...new Set(accessibleDepartmentItems.map((item) => item.group!))];

  return (
    <>
      {/* Bireysel Süreçler — herkes görür */}
      <SidebarGroup>
        <SidebarGroupLabel>Bireysel Süreçler</SidebarGroupLabel>
        <SidebarMenu>
          <NavItems items={personalItems} pathname={pathname} />
        </SidebarMenu>
      </SidebarGroup>

      {/* Departman Süreçleri — sadece yetkili kullanıcılar görür */}
      {departmentGroups.map((group) => {
        const groupItems = accessibleDepartmentItems.filter((item) => item.group === group);
        return (
          <SidebarGroup key={group}>
            <SidebarGroupLabel>{group}</SidebarGroupLabel>
            <SidebarMenu>
              <NavItems items={groupItems} pathname={pathname} />
            </SidebarMenu>
          </SidebarGroup>
        );
      })}

      {/* Takip — herkes görür */}
      <SidebarGroup>
        <SidebarGroupLabel>Takip</SidebarGroupLabel>
        <SidebarMenu>
          <NavItems items={visibleTrackingItems} pathname={pathname} />
        </SidebarMenu>
      </SidebarGroup>
    </>
  );
}

