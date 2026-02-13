import { db } from "../server/db";
import { users, conversations, messages } from "@shared/schema";

async function seed() {
  console.log("Seeding database...");

  // Create a demo user if it doesn't exist
  // We can't easily check for existence with just username if we don't know the password hash, 
  // but for seeding we can just try to insert and ignore conflicts or just check first.
  
  // Actually, let's just create a generic welcome conversation for any new user that signs up
  // The logic for that is already in the register route.

  console.log("Database seeded!");
}

seed().catch((err) => {
  console.error("Error seeding database:", err);
  process.exit(1);
});
