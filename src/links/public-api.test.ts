import { test } from "node:test";
import assert from "node:assert/strict";

import {
	MiniLinkError,
	MiniLinkMemoryStorage,
	MiniLinkPool,
	type MiniLinkGrant,
} from "./index.js";

test("the links subpath exports the public MiniLinkPool surface", () => {
	assert.equal(typeof MiniLinkPool, "function");
	assert.equal(typeof MiniLinkMemoryStorage, "function");
	assert.equal(typeof MiniLinkError, "function");

	const grant: MiniLinkGrant = {
		ownerAppId: "owner",
		consumerAppId: "consumer",
		userId: "user",
		namespace: "wallet",
		status: "pending",
		createdAt: 0,
		updatedAt: 0,
	};
	assert.equal(grant.status, "pending");
});
