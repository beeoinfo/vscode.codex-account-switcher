function individualLimit(value) {
  if (!value) return null;
  const limit = Number(value.limit);
  const used = Number(value.used);
  const reported = value.remainingPercent ?? value.remaining_percent;
  const remaining = reported == null ? (limit > 0 && Number.isFinite(used) ? 100 * (1 - used / limit) : NaN) : Number(reported);
  if (!Number.isFinite(remaining)) return null;
  return { remainingPercent: Math.max(0, Math.min(100, remaining)), resetsAt: value.resetsAt ?? value.resets_at ?? value.reset_at ?? null };
}

function resetText(timestamp, relative, now = Date.now()) {
  if (!timestamp) return '';
  const date = new Date(timestamp * 1000);
  if (!Number.isFinite(date.getTime())) return '';
  const minutes = Math.max(0, Math.ceil((date.getTime() - now) / 60000));
  const timeText = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (!relative) {
    const hours = Math.floor(minutes / 60);
    const duration = hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
    return `resets in ${duration} (${timeText})`;
  }
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const duration = days ? `${days}d ${hours}h` : `${hours}h ${minutes % 60}m`;
  const dateText = date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' });
  return `resets in ${duration} (${dateText} ${timeText})`;
}

module.exports = { individualLimit, resetText };
