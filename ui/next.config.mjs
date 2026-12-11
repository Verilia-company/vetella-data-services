export default {
  output: "export",
  devIndicators: false,
  env: {
    NEXT_PUBLIC_REVIEW: process.env.VERCEL_ENV === "preview" ? "yes" : "no",
  },
};
