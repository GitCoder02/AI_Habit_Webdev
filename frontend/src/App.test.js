import { fireEvent, render, screen } from "@testing-library/react";
import Toast from "./components/Toast";
import WellnessCard from "./components/WellnessCard";
import ThemeToggle from "./components/ThemeToggle";
import { ThemeProvider } from "./context/ThemeContext";

test("renders Toast notification message", () => {
  render(<Toast message="Streak preserved!" type="success" onClose={() => {}} />);
  expect(screen.getByText("Streak preserved!")).toBeInTheDocument();
});

test("ThemeToggle switches light and dark class on documentElement", () => {
  localStorage.removeItem("theme");
  document.documentElement.classList.remove("dark");

  render(
    <ThemeProvider>
      <ThemeToggle showLabel />
    </ThemeProvider>
  );

  const btn = screen.getByRole("button", { name: /switch to dark mode/i });
  fireEvent.click(btn);
  expect(document.documentElement.classList.contains("dark")).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: /switch to light mode/i }));
  expect(document.documentElement.classList.contains("dark")).toBe(false);
});

test("renders WellnessCard burnout shield and habit stacking recommendation", () => {
  render(
    <WellnessCard
      loading={false}
      wellness={{
        burnoutScore: 42,
        riskLevel: "moderate",
        signals: ["1 high-load day ahead"],
        summary: "Protect a short recharge window today.",
        recoveryActions: [
          {
            id: "block_decompression",
            title: "Block 45m Decompression",
            description: "Add a recharge break.",
            action: { action: "block_decompression", payload: {} },
          },
        ],
      }}
      weeklyReview={{
        consistencyScore: 80,
        stats: { completedInLast7Days: 4, totalHabits: 5, eventsNext7Days: 3, avgGoalProgress: 60 },
        highlights: ["Consistent morning routine"],
        habitStacking: {
          anchorHabit: "Morning Run",
          newMicroHabit: "2-Minute Stretch",
          cueFormula: 'After I finish "Morning Run", I will stretch for 2 minutes.',
          rationale: "Builds recovery into your run.",
        },
      }}
    />
  );

  expect(screen.getByText(/Moderate Burnout Risk/i)).toBeInTheDocument();
  expect(screen.getByText(/80% Consistency/i)).toBeInTheDocument();
  expect(screen.getByText(/Add Stacked Habit/i)).toBeInTheDocument();
});
