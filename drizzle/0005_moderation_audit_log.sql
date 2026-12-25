CREATE TABLE "moderation_audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_subject" varchar(255) NOT NULL,
  "actor_email" varchar(254) NOT NULL,
  "target_type" varchar(20) NOT NULL,
  "target_id" uuid NOT NULL,
  "related_target_id" uuid,
  "decision" varchar(24) NOT NULL,
  "previous_status" varchar(32) NOT NULL,
  "next_status" varchar(32) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "moderation_audit_actor_subject_nonempty" CHECK (length(trim("actor_subject")) > 0),
  CONSTRAINT "moderation_audit_actor_email_nonempty" CHECK (length(trim("actor_email")) > 0),
  CONSTRAINT "moderation_audit_target_type_valid" CHECK ("target_type" IN ('store', 'product', 'report')),
  CONSTRAINT "moderation_audit_decision_valid" CHECK ("decision" IN ('approve', 'reject', 'publish', 'actioned', 'dismissed')),
  CONSTRAINT "moderation_audit_status_nonempty" CHECK (length(trim("previous_status")) > 0 AND length(trim("next_status")) > 0)
);
--> statement-breakpoint
CREATE INDEX "moderation_audit_target_created_idx" ON "moderation_audit_log" USING btree ("target_type", "target_id", "created_at");
--> statement-breakpoint
CREATE INDEX "moderation_audit_actor_created_idx" ON "moderation_audit_log" USING btree ("actor_subject", "created_at");
--> statement-breakpoint
CREATE FUNCTION reject_moderation_audit_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'moderation_audit_log_is_append_only';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "moderation_audit_log_append_only"
BEFORE UPDATE OR DELETE ON "moderation_audit_log"
FOR EACH ROW EXECUTE FUNCTION reject_moderation_audit_mutation();
--> statement-breakpoint
CREATE TRIGGER "moderation_audit_log_no_truncate"
BEFORE TRUNCATE ON "moderation_audit_log"
FOR EACH STATEMENT EXECUTE FUNCTION reject_moderation_audit_mutation();
