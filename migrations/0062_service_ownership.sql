-- Only the assignment is stored. Membership, service identity and proposal
-- authority remain with their existing owners. Never cascade a source deletion
-- into a lost handover record.
CREATE TABLE creator_service_ownership (
  workspace_id TEXT NOT NULL REFERENCES creator_workspaces(id),
  service_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version > 0),
  evidence TEXT NOT NULL CHECK(json_valid(evidence)),
  assignment TEXT NOT NULL CHECK(json_valid(assignment)),
  actor TEXT NOT NULL,
  reason TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  PRIMARY KEY(workspace_id, service_id, version)
);
CREATE TRIGGER creator_ownership_no_update BEFORE UPDATE ON creator_service_ownership
BEGIN
  SELECT RAISE(ABORT, 'Assignments are append-only');
END;
CREATE TRIGGER creator_ownership_no_delete BEFORE DELETE ON creator_service_ownership
BEGIN
  SELECT RAISE(ABORT, 'Assignments are append-only');
END;

-- A grant describes a proposal target only. Its expiry, connection rotation
-- and resource configuration releases do not create new service identities.
CREATE VIEW creator_service_sources AS
  SELECT workspace_id,'resource:' || id AS service_id,state,
    json_object('source','resource','app',app,'account',account_id,
      'environment',environment,'kind',environment,'target',target,
      'instance',id,'rolePack',NULL,'grantRoles',NULL) AS evidence
  FROM creator_app_resources
  UNION ALL
  SELECT workspace_id,'grant:' || id,
    CASE WHEN revoked_at IS NOT NULL THEN 'revoked'
         WHEN julianday(expires_at) > julianday('now') THEN 'proposal-only'
         ELSE 'expired' END,
    json_object('source','grant','app',app,'account',account_id,
      'environment',environment_id,'kind',environment_kind,'target',id,
      'instance',id,'rolePack',role_pack,'agent',agent_id,'issued',issued_at,
      'grantRoles',json_object('primary',owner_id,'deputy',fallback_id))
  FROM creator_agent_grants;

ALTER TABLE creator_agent_proposal_reviews ADD COLUMN ownership_version INTEGER;
