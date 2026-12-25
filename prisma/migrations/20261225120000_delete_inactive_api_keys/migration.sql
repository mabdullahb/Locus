-- Removing an API key, or replacing it with another provider of the same
-- kind, used to switch the key off instead of deleting it. Nothing reads a
-- switched-off key and the settings page cannot show or remove one, so the
-- encrypted keys were kept for no purpose. Delete them.
DELETE FROM "UserApiKey" WHERE "isActive" = false;
