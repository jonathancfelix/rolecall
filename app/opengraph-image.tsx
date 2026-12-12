import { ImageResponse } from "next/og";

export const alt =
  "RoleCall — everyone ranks three roles, and the app assigns fair roles when the last person picks";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const picks = ["1st choice", "2nd choice", "3rd choice"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          color: "white",
          background:
            "linear-gradient(135deg, #6d28d9 0%, #4f46e5 52%, #4c1d95 100%)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Soft corner glows */}
        <div
          style={{
            position: "absolute",
            top: -170,
            right: -120,
            width: 460,
            height: 460,
            borderRadius: 9999,
            background: "rgba(232, 121, 249, 0.28)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -220,
            left: -140,
            width: 480,
            height: 480,
            borderRadius: 9999,
            background: "rgba(255, 255, 255, 0.10)",
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 56,
              height: 56,
              borderRadius: 18,
              background: "rgba(255, 255, 255, 0.16)",
              border: "1px solid rgba(255, 255, 255, 0.28)",
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            R
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            RoleCall
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 86,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: "-0.045em",
            }}
          >
            Everyone ranks.
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 86,
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: "-0.045em",
              color: "#ede9fe",
            }}
          >
            RoleCall decides.
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 26,
              fontSize: 30,
              color: "rgba(255, 255, 255, 0.82)",
            }}
          >
            Fair group-project roles. No accounts. One link.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", gap: 12 }}>
            {picks.map((pick, index) => (
              <div
                key={pick}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "12px 20px",
                  borderRadius: 9999,
                  background: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  fontSize: 22,
                  color: "rgba(255, 255, 255, 0.92)",
                }}
              >
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 28,
                    height: 28,
                    borderRadius: 9999,
                    background: "white",
                    color: "#5b21b6",
                    fontSize: 16,
                    fontWeight: 700,
                  }}
                >
                  {index + 1}
                </span>
                {pick}
              </div>
            ))}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "rgba(255, 255, 255, 0.66)",
            }}
          >
            Reveal when everyone picks
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
