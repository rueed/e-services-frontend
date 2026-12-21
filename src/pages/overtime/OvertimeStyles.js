const fieldControl =
  "box-border w-full rounded-(--radius-sm) border border-(--border) bg-(--surface) px-3 py-2.5 text-[15px] text-(color:--text) focus:border-(--primary) focus:[outline:none]! focus:[box-shadow:0_0_0_3px_var(--primary-soft)]";

export const styles = {
  field: "flex min-w-0 flex-col gap-2",
  fieldLabel: "text-[14px] font-medium text-(color:--text)",
  fieldControl,
  readOnlyControl:
    `${fieldControl} cursor-default read-only:bg-(--bg) read-only:text-(color:--text-muted)`,
  actionButton:
    "cursor-pointer rounded-(--radius-sm) px-6 py-2.5 text-[14px] font-medium [@media(max-width:480px)]:w-full",
  sectionHeading:
    "m-0! flex items-center gap-2.5 border-b border-(--border) pb-3 text-[16px] font-bold text-(color:--text)! before:h-4 before:w-1 before:rounded-full before:bg-(--primary) before:content-['']",
  formGrid: "grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4",
  fieldError: "m-0 text-[13px] text-(color:--danger)",
  invalidBorder: "border-(--danger)!",
  previewReadOnlyControl:
    "w-full rounded-(--radius-sm) border border-(--border) bg-(--bg) px-3 py-2.5 text-[15px] text-(color:--text-muted) cursor-default",
  filterField: "flex flex-col gap-2",
  filterControl:
    "w-full rounded-(--radius-sm) border border-(--border) bg-(--surface) px-3 py-2.5 text-[14px] text-(color:--text) focus:border-(--primary) focus:[outline:none]! focus:[box-shadow:0_0_0_3px_var(--primary-soft)] disabled:bg-(--bg) disabled:text-(color:--text-muted)",
  managerActionButton:
    "cursor-pointer rounded-(--radius-sm) px-4 py-2.5 text-[14px] font-semibold whitespace-nowrap transition-colors hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed",
  tableHeader:
    "border-b border-(--border) bg-[#dfebff] px-3 py-3 text-left text-[13.5px] font-bold text-(color:--text) whitespace-nowrap",
  tableCell:
    "border-b border-(--border) px-3 py-3 text-[14px] text-(color:--text) whitespace-nowrap",
  tableCheckbox: "h-4 w-4 cursor-pointer accent-(--primary) disabled:cursor-not-allowed",
  viewButton:
    "cursor-pointer rounded-(--radius-sm) border border-(--border) bg-(--surface) px-3 py-2 text-[13px] font-semibold text-(color:--primary) whitespace-nowrap transition-colors hover:border-(--primary) hover:bg-(--primary-soft)",
  tab: "flex-1 text-center rounded-(--radius-sm) px-4 py-2.5 text-[14px] font-medium no-underline",
  dialogOverlay: "fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--text)_40%,transparent)] p-4",
  dialogHeading: "m-0! text-[24px]! font-semibold",
  dialogCloseButton: "cursor-pointer text-[24px] text-(color:--text-muted)",
  dialogHeader: "flex items-center justify-between mb-4",
  dialogDescription: "mb-5 text-(color:--text-muted)",
  dialogSummaryFirstRow: "flex items-center justify-between border-b border-(--border) pb-3",
  dialogSummaryLastRow: "flex items-center justify-between pt-3",
  mutedText: "text-(color:--text-muted)",
  dialogActions: "flex justify-end gap-3 border-t border-(--border) pt-4",
  dialogCancelButton:
    "cursor-pointer rounded-(--radius-sm) border border-(--border) bg-(--surface) px-5 py-2.5 text-[14px] font-medium hover:bg-(--bg)",
  previewSection: "flex flex-col gap-4 mb-6",
  rejectionSummary: "rounded-(--radius-sm) border border-(--border) bg-(--bg) p-4 mb-5",
};
