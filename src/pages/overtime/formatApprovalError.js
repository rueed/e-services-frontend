export function formatApprovalError(message) {
  if (!/insufficient paid overtime balance/i.test(message)) return message;

  return message.replace(/(\b(?:available|required):\s*)(-?\d+)\s+minutes?\b/gi, (_, label, minutes) => {
    const hours = Number((Number(minutes) / 60).toFixed(2));
    return `${label}${hours} ${Math.abs(hours) === 1 ? "hour" : "hours"}`;
  });
}
