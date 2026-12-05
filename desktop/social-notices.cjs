function socialNotices(previous, next, now = Date.now()) {
  if (!previous) return [];
  const old = new Map((previous.friendships ?? []).map(f => [f.id, f.status]));
  const shares = new Set((previous.shares ?? []).map(s => s.id));
  const notice = (id, body, url) => ({ id, category: 'desktop-social', body, title: 'Tu círculo en Ritmo', url,
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 86400000).toISOString() });
  return [
    ...(next.friendships ?? []).filter(f => f.status === 'incoming' && !old.has(f.id))
      .map(f => notice(f.id, `${f.username} quiere agregarte como amigo.`, '#amigos')),
    ...(next.friendships ?? []).filter(f => f.status === 'accepted' && old.get(f.id) === 'outgoing')
      .map(f => notice(f.id, `${f.username} aceptó tu solicitud.`, '#amigos')),
    ...(next.shares ?? []).filter(s => !shares.has(s.id))
      .map(s => notice(s.id, `${s.username} te compartió una receta.`, '#amigos/recetas'))
  ];
}
module.exports = { socialNotices };
