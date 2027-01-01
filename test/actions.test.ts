import assert from "node:assert/strict";
import { test } from "node:test";
import * as admin from "../backend/actions/admin.ts";
import * as participant from "../backend/actions/participant.ts";
import * as visitor from "../backend/actions/public.ts";
import * as owner from "../backend/actions/super-admin.ts";

test("the action list matches section 4, plus the two reads, two admin actions and the email box", () => {
  const names = (o: object) => Object.keys(o).sort().join(" ");
  const list = (s: string) => s.split(" ").sort().join(" ");
  assert.equal(names(visitor), list("getLanding getGallery startRegistration submitRegistration resendMyEmail setPassword logIn logOut forgotPassword"));
  assert.equal(names(participant), list("getDashboard startUpgrade submitUpgrade createTeam joinTeam startPhotoUpload submitPhoto"));
  assert.equal(names(admin), list("listPeople updatePerson changeRegistration viewScreenshot exportPeople sendLoginEmail sendTestEmail sendLoginTo listTeams listWithoutTeam saveAnnouncement deleteAnnouncement saveSettings saveFaq setPhotoForm listPhotos getPhotoLinks getAdminSettings getResults saveResults setCertificates setGallery startGalleryCopy submitGalleryCopy"));
  assert.equal(names(owner), list("savePrices saveUpi saveQrImage removeQrImage setOpen getMoney addClubMember previewTeams confirmTeams movePerson addAdmin removeAdmin exportBackup getOwnerSettings isOwner"));
});
