"use client";

// Vekalet tanımlama formu (Faz B / B3, REBV-51).
// Yalnız delegations.manage_all (Genel Müdür = Admin, Yönetici) açabilir.
// mode="self": kendi adına vekil tanımlar (profil sayfası).
// mode="admin": herkes adına tanımlar (Vekaletler sayfası).
// Belge türleri çoklu seçilir (/api/delegations/options: aktif süreçler − İK onay formları);
// seçilen türler tek vekâlet olarak kaydedilir (group_id).

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useUser } from "@/lib/contexts/user-context";
import { istanbulInputToTimestamptz, utcToIstanbulInput } from "@/lib/timezone";

const formSchema = z
  .object({
    delegator_employee_id: z.string().optional(),
    delegate_employee_id: z.string().min(1, "Vekil seçimi zorunludur"),
    workflow_codes: z.array(z.string()).min(1, "En az bir belge türü seçin"),
    starts_at: z.string().min(1, "Başlangıç zorunludur"),
    ends_at: z.string().min(1, "Bitiş zorunludur"),
    reason: z.string().max(500, "En fazla 500 karakter").optional(),
  })
  .refine((v) => new Date(v.ends_at) > new Date(v.starts_at), {
    message: "Bitiş, başlangıçtan sonra olmalıdır",
    path: ["ends_at"],
  })
  .refine((v) => !v.delegator_employee_id || v.delegator_employee_id !== v.delegate_employee_id, {
    message: "Kişi kendisini vekil olarak seçemez",
    path: ["delegate_employee_id"],
  });

type FormValues = z.infer<typeof formSchema>;

interface OptionEmployee {
  id: string;
  first_name: string;
  last_name: string;
  position_title: string | null;
}

interface OptionWorkflow {
  id: string;
  code: string;
  name: string;
}

interface DelegationSheetProps {
  mode: "self" | "admin";
  trigger: React.ReactNode;
  onCreated?: () => void;
}

function defaultRange(): { starts_at: string; ends_at: string } {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { starts_at: utcToIstanbulInput(start), ends_at: utcToIstanbulInput(end) };
}

export function DelegationSheet({ mode, trigger, onCreated }: DelegationSheetProps) {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [employees, setEmployees] = useState<OptionEmployee[]>([]);
  const [workflows, setWorkflows] = useState<OptionWorkflow[]>([]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      delegator_employee_id: "",
      delegate_employee_id: "",
      workflow_codes: [],
      reason: "",
      ...defaultRange(),
    },
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setIsLoadingOptions(true);
    fetch("/api/delegations/options")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const emps: OptionEmployee[] = data.employees || [];
        const wfs: OptionWorkflow[] = data.workflows || [];
        setEmployees(emps);
        setWorkflows(wfs);
      })
      .catch((err) => {
        console.error("[delegation-sheet] options failed:", err);
        toast.error("Seçenekler yüklenemedi");
      })
      .finally(() => {
        if (!cancelled) setIsLoadingOptions(false);
      });
    return () => {
      cancelled = true;
    };
     
  }, [open]);

  // Admin modunda "adına" listesi: adaylar + kendisi (options kendisini hariç tutar)
  const delegatorOptions = useMemo<OptionEmployee[]>(() => {
    if (mode !== "admin") return [];
    const self: OptionEmployee[] =
      user?.employeeId && user.name
        ? [
            {
              id: user.employeeId,
              first_name: user.name,
              last_name: "",
              position_title: null,
            },
          ]
        : [];
    return [...self, ...employees].sort((a, b) =>
      `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`, "tr")
    );
  }, [mode, employees, user]);

  const selectedDelegator = form.watch("delegator_employee_id");
  const delegateOptions = useMemo(() => {
    const excludeId = mode === "admin" ? selectedDelegator : user?.employeeId;
    return employees.filter((e) => e.id !== excludeId);
  }, [employees, mode, selectedDelegator, user?.employeeId]);

  const selectedCodes = form.watch("workflow_codes");
  const allSelected = workflows.length > 0 && selectedCodes.length === workflows.length;

  const onSubmit = async (values: FormValues) => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/delegations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          delegator_employee_id:
            mode === "admin" && values.delegator_employee_id ? values.delegator_employee_id : undefined,
          delegate_employee_id: values.delegate_employee_id,
          workflow_codes: values.workflow_codes,
          starts_at: istanbulInputToTimestamptz(values.starts_at),
          ends_at: istanbulInputToTimestamptz(values.ends_at),
          reason: values.reason?.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Vekalet kaydedilemedi");
      }
      toast.success("Vekalet tanımlandı");
      setOpen(false);
      form.reset({
        delegator_employee_id: "",
        delegate_employee_id: "",
        workflow_codes: [],
        reason: "",
        ...defaultRange(),
      });
      onCreated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Vekalet kaydedilemedi");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Vekalet Tanımla</SheetTitle>
          <SheetDescription>
            {mode === "admin"
              ? "Seçilen kişi adına, belirtilen tarih aralığında vekil tanımlayın."
              : "İzinli olduğunuz dönemde, seçtiğiniz belge türlerinde onaylarınızı sizin adınıza kim verecek?"}
          </SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4 px-4 pb-4">
            {mode === "admin" && (
              <FormField
                control={form.control}
                name="delegator_employee_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Adına (vekalet veren)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ""} disabled={isLoadingOptions}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Kişi seçin" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {delegatorOptions.map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.first_name} {e.last_name}
                            {e.position_title ? ` — ${e.position_title}` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="delegate_employee_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vekil</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ""} disabled={isLoadingOptions}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={isLoadingOptions ? "Yükleniyor..." : "Vekil seçin"} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {delegateOptions.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.first_name} {e.last_name}
                          {e.position_title ? ` — ${e.position_title}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Yalnız uygulama hesabı olan aktif çalışanlar listelenir.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="workflow_codes"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between gap-2">
                    <FormLabel>Belge türleri</FormLabel>
                    {workflows.length > 0 && (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0"
                        onClick={() =>
                          field.onChange(allSelected ? [] : workflows.map((w) => w.code))
                        }
                      >
                        {allSelected ? "Seçimi temizle" : "Tümünü seç"}
                      </Button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto rounded-md border p-2">
                    {isLoadingOptions ? (
                      <p className="p-2 text-sm text-muted-foreground">Yükleniyor...</p>
                    ) : (
                      workflows.map((w) => {
                        const checked = field.value.includes(w.code);
                        return (
                          <label
                            key={w.code}
                            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted/60"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                field.onChange(
                                  v === true
                                    ? [...field.value, w.code]
                                    : field.value.filter((c) => c !== w.code)
                                )
                              }
                            />
                            {w.name}
                          </label>
                        );
                      })
                    )}
                  </div>
                  <FormDescription>
                    Vekil yalnız seçilen türlerde ve belirtilen süre boyunca onay verebilir, revize
                    isteyebilir ve adıma düşen dosyaları yükleyebilir; kendi imzasını atar, kayıtlarda
                    &quot;vekaleten&quot; görünür. İK onay formları (ücret bilgisi) vekalete kapalıdır.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="starts_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Başlangıç</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="ends_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bitiş</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Gerekçe (isteğe bağlı)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Örn. yıllık izin" {...field} value={field.value || ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <SheetFooter className="px-0">
              <Button type="submit" disabled={isSubmitting || isLoadingOptions}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Kaydet
              </Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
