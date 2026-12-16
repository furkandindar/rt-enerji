// V5: Workflow code → frontend form route eşlemesi.
// Yaşam döngüsü aksiyonları (Düzenle, Yeniden Gönder) bu eşlemeden
// "yeni talep" formuna `?edit=<requestId>` query'siyle yönlendirir.

/**
 * Düzenleme akışına dahil olan workflow code'ları → /<form>/new route'u.
 * Buraya eklenmeyen workflow tipleri için "Düzenle" butonu UI'da görünmez.
 */
export const WORKFLOW_EDIT_ROUTE: Record<string, string> = {
  ANNUAL_LEAVE: '/leave-requests/new',
  SHORT_LEAVE: '/leave-requests/new',
  REMOTE_WORK: '/remote-work/new',
  EXPENSE_FORM: '/expense-form/new',
  COMPARISON_FORM: '/comparison-form/new',
  SALARY_ADVANCE: '/salary-advance/new',
  OVERTIME: '/overtime/new',
  EMPLOYEE_SEPARATION: '/separation/new',
  TRAVEL_ASSIGNMENT: '/travel-assignment/new',
  REQUEST_FORM: '/request-form/new',
  FINANCE_APPROVAL_COVER: '/finance-approval-cover/new',
  ACCOUNTING_APPROVAL_COVER: '/accounting-approval-cover/new',
  APPROVAL_LETTER: '/approval-letter/new',
  STAMP_APPROVAL: '/stamp-approval/new',
  EMPLOYEE_ONBOARDING: '/onboarding/new',
  EMPLOYEE_ONBOARDING_APPROVAL: '/onboarding-approval/new',
  EMPLOYEE_SEPARATION_APPROVAL: '/separation-approval/new',
  CONTRACT_COVER: '/contract-cover/new',
};

/**
 * Workflow code'una karşılık düzenleme URL'ini üretir.
 * Tip desteklenmiyorsa null döner — UI buton göstermemeli.
 */
export function getEditUrl(workflowCode: string | null | undefined, requestId: string): string | null {
  if (!workflowCode) return null;
  const base = WORKFLOW_EDIT_ROUTE[workflowCode];
  if (!base) return null;
  return `${base}?edit=${encodeURIComponent(requestId)}`;
}

/**
 * PATCH API endpoint'inin yolu (lifecycle aksiyonları için).
 * Eğer null dönerse bu workflow için edit destek yok demektir.
 */
export const WORKFLOW_PATCH_ROUTE: Record<string, string> = {
  ANNUAL_LEAVE: '/api/leave-requests',
  SHORT_LEAVE: '/api/leave-requests',
  REMOTE_WORK: '/api/leave-requests',
  EXPENSE_FORM: '/api/expense-form',
  COMPARISON_FORM: '/api/comparison-form',
  SALARY_ADVANCE: '/api/salary-advance',
  OVERTIME: '/api/overtime',
  EMPLOYEE_SEPARATION: '/api/separation',
  TRAVEL_ASSIGNMENT: '/api/travel-assignment',
  REQUEST_FORM: '/api/request-form',
  FINANCE_APPROVAL_COVER: '/api/finance-approval-cover',
  ACCOUNTING_APPROVAL_COVER: '/api/accounting-approval-cover',
  APPROVAL_LETTER: '/api/approval-letter',
  STAMP_APPROVAL: '/api/stamp-approval',
  EMPLOYEE_ONBOARDING: '/api/onboarding',
  EMPLOYEE_ONBOARDING_APPROVAL: '/api/onboarding-approval',
  EMPLOYEE_SEPARATION_APPROVAL: '/api/separation-approval',
  CONTRACT_COVER: '/api/contract-cover',
};

export function getPatchUrl(workflowCode: string | null | undefined, requestId: string): string | null {
  if (!workflowCode) return null;
  const base = WORKFLOW_PATCH_ROUTE[workflowCode];
  if (!base) return null;
  return `${base}/${encodeURIComponent(requestId)}`;
}
