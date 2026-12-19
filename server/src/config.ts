import "dotenv/config";

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  throw new Error(
    "JWT_SECRET is missing or too short. Set it in server/.env (at least 16 characters).",
  );
}

export const config = {
  jwtSecret,
};
