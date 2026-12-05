export async function logAudit(client, entry) {
  return client.audit_log.create({
    data: {
      actor_id: entry.user_id,
      action: entry.action,
      target_type: entry.entity_type,
      target_id: entry.entity_id,
      metadata: entry.details ?? null
    }
  });
}
