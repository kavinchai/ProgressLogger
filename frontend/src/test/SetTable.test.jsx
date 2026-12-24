import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import SetTable from "../components/SetTable";
import useUnitStore from "../store/unitStore";
import { localDateStr } from "../utils/date";

vi.mock("../api", () => ({ default: { post: vi.fn() } }));
vi.mock("../components/SetTable.css", () => ({}));
vi.mock("../components/SwipeRow.css", () => ({}));
vi.mock("../components/MoreMenu.css", () => ({}));
import api from "../api";

const LAST = [
	{ setNumber: 1, reps: 5, weightLbs: 185 },
	{ setNumber: 2, reps: 4, weightLbs: 185 },
];
const LAST_BW = [
	{
		setNumber: 1,
		reps: 8,
		weightLbs: 170,
		bodyweight: true,
		addedWeightLbs: null,
	},
	{
		setNumber: 2,
		reps: 8,
		weightLbs: 195,
		bodyweight: true,
		addedWeightLbs: 25,
	},
];

let latest;
function Harness({
	initial,
	lastSets = [],
	bodyWeight = null,
	date = "2026-12-08",
	onWeightLogged,
}) {
	const [exercise, setExercise] = useState(initial);
	latest = exercise;
	return (
		<SetTable
			exercise={exercise}
			onChange={setExercise}
			lastSets={lastSets}
			bodyWeight={bodyWeight}
			date={date}
			onWeightLogged={onWeightLogged}
		/>
	);
}

const blank = (extra = {}) => ({
	exerciseName: "Bench Press",
	sets: [],
	...extra,
});

beforeEach(() => {
	vi.clearAllMocks();
	useUnitStore.setState({ unit: "lbs" });
});

describe("SetTable — last time filled in", () => {
	it("shows the column headings and one row per set from last time", () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		for (const h of ["Set", "Last time", "lbs", "Reps"]) {
			expect(screen.getByText(h)).toBeInTheDocument();
		}
		expect(screen.getByText("185 × 5")).toBeInTheDocument();
		expect(screen.getByText("185 × 4")).toBeInTheDocument();
		expect(screen.getByLabelText("Set 2 weight")).toHaveAttribute(
			"placeholder",
			"185",
		);
		expect(screen.getByLabelText("Set 2 reps")).toHaveAttribute(
			"placeholder",
			"4",
		);
	});

	it("shows a dash under Last time for an exercise never done before", () => {
		render(
			<Harness
				initial={blank({ sets: [{ setNumber: 1, reps: "", weightLbs: "" }] })}
			/>,
		);
		expect(screen.getByText("—")).toBeInTheDocument();
		expect(screen.getByLabelText("Set 1 reps")).toHaveAttribute(
			"placeholder",
			"0",
		);
	});

	it("the ✓ ticks a set and a second tap unticks it", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		const tick = screen.getByRole("button", { name: "Log set 2" });
		expect(tick).toHaveAttribute("aria-pressed", "false");
		await userEvent.click(tick);
		expect(tick).toHaveAttribute("aria-pressed", "true");
		expect(latest.sets[1].done).toBe(true);
		await userEvent.click(tick);
		expect(latest.sets[1].done).toBe(false);
	});

	it("typing a number ticks the set", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		await userEvent.clear(screen.getByLabelText("Set 1 weight"));
		await userEvent.type(screen.getByLabelText("Set 1 weight"), "190");
		expect(latest.sets[0]).toMatchObject({ weightLbs: "190", done: true });
		expect(screen.getByRole("button", { name: "Log set 1" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
	});

	it("+ Set adds a row that starts as a copy of the row above", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		await userEvent.click(screen.getByRole("button", { name: "+ Set" }));
		expect(screen.getByLabelText("Set 3 weight")).toHaveAttribute(
			"placeholder",
			"185",
		);
		expect(screen.getByLabelText("Set 3 reps")).toHaveAttribute(
			"placeholder",
			"4",
		);
	});

	it("shows kg in the heading and last time when the unit is kg", () => {
		useUnitStore.setState({ unit: "kg" });
		render(
			<Harness
				initial={blank()}
				lastSets={[{ setNumber: 1, reps: 5, weightLbs: 187.4 }]}
			/>,
		);
		expect(screen.getByText("kg")).toBeInTheDocument();
		expect(screen.getByText("85 × 5")).toBeInTheDocument();
	});
});

describe("SetTable — bodyweight", () => {
	const BW = { weightLbs: 172, logDate: localDateStr(new Date()) };

	it("fills the weight box with the latest weigh-in, tagged BW, and says where it came from", () => {
		render(
			<Harness
				initial={blank({ exerciseName: "Pull-ups" })}
				lastSets={LAST_BW}
				bodyWeight={BW}
			/>,
		);
		expect(
			screen.getByText(/body weight/i, { selector: ".st-bw-line" }),
		).toHaveTextContent("Body Weight 172 lbs · logged today");
		const box = screen.getByRole("button", { name: "Set 1 weight" });
		expect(box).toHaveTextContent("172");
		expect(box).toHaveTextContent("BW");
		expect(screen.getByText("BW × 8")).toBeInTheDocument();
		expect(screen.getByText("BW+25 × 8")).toBeInTheDocument();
		// Set 2 carries last time's extra: 172 + 25
		expect(
			screen.getByRole("button", { name: "Set 2 weight" }),
		).toHaveTextContent("197");
	});

	it("an older weigh-in says its date", () => {
		render(
			<Harness
				initial={blank({ exerciseName: "Pull-ups" })}
				lastSets={LAST_BW}
				bodyWeight={{ weightLbs: 174, logDate: "2026-11-30" }}
				date="2026-12-01"
			/>,
		);
		expect(screen.getByText(/logged Nov 30/)).toBeInTheDocument();
	});

	it("tapping a BW box adds extra weight to that set", async () => {
		render(
			<Harness
				initial={blank({ exerciseName: "Dips", bodyweight: true })}
				bodyWeight={BW}
			/>,
		);
		await userEvent.click(screen.getByRole("button", { name: "+ Set" }));
		await userEvent.click(screen.getByRole("button", { name: "Set 1 weight" }));
		const menu = screen.getByRole("group", { name: "Set 1 weight" });
		await userEvent.type(within(menu).getByLabelText("Extra weight"), "25");
		expect(latest.sets[0]).toMatchObject({ added: "25", done: true });
		expect(
			screen.getByRole("button", { name: "Set 1 weight" }),
		).toHaveTextContent("197");
		expect(
			screen.getByRole("button", { name: "Set 1 weight" }),
		).toHaveTextContent("BW+25");
	});

	it("with no weigh-in the box says BW and the weight can be logged right there", async () => {
		api.post.mockResolvedValue({});
		const onWeightLogged = vi.fn();
		render(
			<Harness
				initial={blank({ exerciseName: "Pull-ups" })}
				lastSets={LAST_BW}
				onWeightLogged={onWeightLogged}
			/>,
		);
		expect(
			screen.getByRole("button", { name: "Set 1 weight" }),
		).toHaveTextContent(/^BW$/);
		await userEvent.click(
			screen.getByRole("button", { name: "Log Your Weight" }),
		);
		await userEvent.type(screen.getByLabelText("Body Weight"), "172");
		await userEvent.click(screen.getByRole("button", { name: "Save Weight" }));
		expect(api.post).toHaveBeenCalledTimes(1);
		expect(api.post).toHaveBeenCalledWith("/weight", {
			logDate: "2026-12-08",
			weightLbs: 172,
		});
		expect(onWeightLogged).toHaveBeenCalled();
	});

	it("tapping out of the body weight field saves it", async () => {
		api.post.mockResolvedValue({});
		render(
			<Harness
				initial={blank({ exerciseName: "Pull-ups" })}
				lastSets={LAST_BW}
				onWeightLogged={vi.fn()}
			/>,
		);
		await userEvent.click(
			screen.getByRole("button", { name: "Log Your Weight" }),
		);
		await userEvent.type(screen.getByLabelText("Body Weight"), "172");
		await userEvent.click(document.body);
		await waitFor(() =>
			expect(api.post).toHaveBeenCalledWith("/weight", {
				logDate: "2026-12-08",
				weightLbs: 172,
			}),
		);
	});
});

describe("SetTable — editing and deleting last time's sets", () => {
	it("last time's numbers sit in the boxes, unticked, ready to edit", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		const weight = screen.getByLabelText("Set 1 weight");
		expect(weight).toHaveValue(185);
		expect(screen.getByRole("button", { name: "Log set 1" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
		await userEvent.type(weight, "180");
		expect(weight).toHaveValue(180);
		expect(latest.sets[0]).toMatchObject({
			weightLbs: "180",
			reps: "5",
			done: true,
		});
	});

	it("tapping a grey number empties the box, keeping it as a hint; tapping away brings it back", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		const reps = screen.getByLabelText("Set 2 reps");
		await userEvent.click(reps);
		expect(reps).toHaveValue(null);
		expect(reps).toHaveAttribute("placeholder", "4");
		await userEvent.click(screen.getByLabelText("Set 1 weight"));
		expect(reps).toHaveValue(4);
		expect(screen.getByRole("button", { name: "Log set 2" })).toHaveAttribute(
			"aria-pressed",
			"false",
		);
	});

	it("tapping a number you already logged keeps it", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		await userEvent.click(screen.getByRole("button", { name: "Log set 1" }));
		const weight = screen.getByLabelText("Set 1 weight");
		await userEvent.click(weight);
		expect(weight).toHaveValue(185);
	});

	it("typing over a number you already logged replaces it", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		await userEvent.click(screen.getByRole("button", { name: "Log set 1" }));
		const weight = screen.getByLabelText("Set 1 weight");
		await userEvent.click(weight);
		await userEvent.keyboard("190");
		expect(weight).toHaveValue(190);
	});

	it("+ Set's new row holds the numbers of the row above", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		await userEvent.click(screen.getByRole("button", { name: "+ Set" }));
		expect(screen.getByLabelText("Set 3 weight")).toHaveValue(185);
		expect(screen.getByLabelText("Set 3 reps")).toHaveValue(4);
	});

	it("a cleared box stays empty, with last time's number as a hint", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		const reps = screen.getByLabelText("Set 2 reps");
		await userEvent.clear(reps);
		expect(reps).toHaveValue(null);
		expect(reps).toHaveAttribute("placeholder", "4");
	});

	it("deletes a set from its menu and renumbers the rest", async () => {
		render(<Harness initial={blank()} lastSets={LAST} />);
		await userEvent.click(
			screen.getByRole("button", { name: "More actions for Set 1" }),
		);
		await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
		expect(screen.queryByLabelText("Set 2 weight")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Set 1 reps")).toHaveValue(4);
		expect(screen.queryByText("185 × 5")).not.toBeInTheDocument();
		expect(latest.sets[0].removed).toBe(true);
	});
});

describe("SetTable — body weight switch, ticks and the × fixes", () => {
	const BW = { weightLbs: 172, logDate: localDateStr(new Date()) };
	const newLift = (name = "Leg Raises") =>
		blank({
			exerciseName: name,
			sets: [{ setNumber: 1, reps: "", weightLbs: "" }],
		});
	const bwSwitch = () =>
		screen.getByRole("switch", { name: "Body weight exercise" });

	it("a new lift has the switch off; turning it on makes the weight box BW", async () => {
		render(<Harness initial={newLift()} bodyWeight={BW} />);
		expect(bwSwitch()).not.toBeChecked();
		await userEvent.click(bwSwitch());
		expect(latest.bodyweight).toBe(true);
		expect(bwSwitch()).toBeChecked();
		expect(
			screen.getByRole("button", { name: "Set 1 weight" }),
		).toHaveTextContent("BW");
		expect(
			screen.getByText(/body weight/i, { selector: ".st-bw-line" }),
		).toHaveTextContent("172 lbs · logged today");
	});

	it("a lift done before as body weight starts on, and turning it off makes it a normal lift", async () => {
		render(
			<Harness
				initial={blank({ exerciseName: "Pull-ups" })}
				lastSets={LAST_BW}
				bodyWeight={BW}
			/>,
		);
		expect(bwSwitch()).toBeChecked();
		await userEvent.click(bwSwitch());
		expect(latest.bodyweight).toBe(false);
		expect(screen.getByLabelText("Set 1 weight").tagName).toBe("INPUT");
	});

	it("there's no floating Use body weight button any more", () => {
		render(<Harness initial={newLift()} bodyWeight={BW} />);
		expect(
			screen.queryByRole("button", { name: /use body weight/i }),
		).not.toBeInTheDocument();
	});

	it("the ✓ does nothing until the set has reps", async () => {
		render(<Harness initial={newLift()} />);
		const tick = screen.getByRole("button", { name: "Log set 1" });
		expect(tick).toHaveAttribute("aria-disabled", "true");
		await userEvent.click(tick);
		expect(tick).toHaveAttribute("aria-pressed", "false");
		await userEvent.type(screen.getByLabelText("Set 1 weight"), "20");
		expect(tick).toHaveAttribute("aria-pressed", "false");
		await userEvent.type(screen.getByLabelText("Set 1 reps"), "8");
		expect(tick).toHaveAttribute("aria-pressed", "true");
		expect(tick).not.toHaveAttribute("aria-disabled", "true");
	});
});

describe("SetTable — runs and timed holds", () => {
	const plank = () => ({ exerciseName: "Plank", sets: [{ setNumber: 1 }] });

	it("a hold logs time, typed like a timer, and typing ticks the set", async () => {
		render(<Harness initial={plank()} />);
		expect(screen.getByRole("button", { name: "Timer" })).toHaveAttribute(
			"aria-pressed",
			"true",
		);
		const time = screen.getByLabelText("Set 1 time");
		await userEvent.type(time, "130");
		expect(time).toHaveValue("1:30");
		expect(latest.sets[0]).toMatchObject({ time: "130", done: true });
	});

	it("the Added Weight switch adds a weight box to each set", async () => {
		render(<Harness initial={plank()} />);
		expect(
			screen.queryByLabelText("Set 1 added weight"),
		).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole("switch", { name: "Added Weight" }));
		await userEvent.type(screen.getByLabelText("Set 1 added weight"), "25");
		expect(latest).toMatchObject({ addedWeight: true });
		expect(latest.sets[0]).toMatchObject({ added: "25" });
	});

	it("shows last time's hold and its weight, and keeps the weight when a new time is typed", async () => {
		render(
			<Harness
				initial={plank()}
				lastSets={[{ setNumber: 1, durationSeconds: 60, addedWeightLbs: 25 }]}
			/>,
		);
		expect(screen.getByText("1:00 +25")).toBeInTheDocument();
		expect(screen.getByLabelText("Set 1 time")).toHaveValue("1:00");
		expect(screen.getByLabelText("Set 1 added weight")).toHaveValue(25);
		await userEvent.type(screen.getByLabelText("Set 1 time"), "45");
		expect(latest.sets[0]).toMatchObject({
			time: "45",
			added: "25",
			done: true,
		});
	});

	it("a run logs distance and time, with no set-number column", async () => {
		render(
			<Harness initial={{ exerciseName: "Run", sets: [{ setNumber: 1 }] }} />,
		);
		expect(screen.queryByText("Set")).not.toBeInTheDocument();
		await userEvent.type(screen.getByLabelText("Set 1 distance"), "3");
		await userEvent.type(screen.getByLabelText("Set 1 time"), "2744");
		expect(latest.sets[0]).toMatchObject({
			distance: "3",
			time: "2744",
			done: true,
		});
	});

	it("the Logs control switches a name it guessed wrong", async () => {
		render(
			<Harness
				initial={{ exerciseName: "Core Circuit", sets: [{ setNumber: 1 }] }}
			/>,
		);
		expect(screen.getByLabelText("Set 1 reps")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: "Timer" }));
		expect(latest.kind).toBe("time");
		expect(screen.getByLabelText("Set 1 time")).toBeInTheDocument();
		expect(screen.queryByLabelText("Set 1 reps")).not.toBeInTheDocument();
	});

	it("each choice says what it logs, in your units", () => {
		useUnitStore.setState({ unit: "kg" });
		render(<Harness initial={plank()} />);
		const logs = screen.getByRole("group", { name: "Logs" });
		expect(logs).toHaveTextContent("Weights" + "kg × reps");
		expect(logs).toHaveTextContent("Timer" + "m:ss");
		expect(logs).toHaveTextContent("Distance" + "km + time");
	});

	it("a hold adds another round, and a run another lap", async () => {
		render(<Harness initial={plank()} />);
		await userEvent.click(screen.getByRole("button", { name: "+ Round" }));
		expect(screen.getByLabelText("Set 2 time")).toBeInTheDocument();

		await userEvent.click(screen.getByRole("button", { name: "Distance" }));
		await userEvent.click(screen.getByRole("button", { name: "+ Lap" }));
		expect(screen.getByLabelText("Set 2 distance")).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "+ Set" }),
		).not.toBeInTheDocument();
	});
});

describe("SetTable — incline walks", () => {
	const walk = () => ({
		exerciseName: "Incline Walk",
		sets: [{ setNumber: 1 }],
	});
	const box = (name) => screen.getByLabelText(`Set 1 ${name}`);
	const LAST_WALK = [
		{
			setNumber: 1,
			distanceMeters: 2414,
			durationSeconds: 1800,
			inclinePercent: 10,
		},
	];

	it("logs time, incline and speed, working out the distance", async () => {
		render(<Harness initial={walk()} />);
		await userEvent.type(box("time"), "3000");
		await userEvent.type(box("incline"), "12");
		expect(latest.sets[0].done).toBe(false);
		await userEvent.type(box("speed"), "3");
		expect(box("distance")).toHaveValue(1.5);
		expect(box("incline")).toHaveValue("12%");
		expect(latest.sets[0].done).toBe(true);
	});

	it("typing the distance works out the speed instead", async () => {
		render(<Harness initial={walk()} />);
		await userEvent.type(box("time"), "3000");
		await userEvent.type(box("distance"), "2");
		expect(box("speed")).toHaveValue(4);
		// A new time keeps the distance that was typed.
		await userEvent.clear(box("time"));
		await userEvent.type(box("time"), "4000");
		expect(box("distance")).toHaveValue(2);
		expect(box("speed")).toHaveValue(3);
	});

	it("starts from last time's numbers; a new time keeps the speed and incline", async () => {
		render(<Harness initial={walk()} lastSets={LAST_WALK} />);
		expect(
			screen.getByText("Last time: 30:00 · 10% · 3.0 mph"),
		).toBeInTheDocument();
		expect(box("incline")).toHaveValue("10%");
		await userEvent.type(box("time"), "2000");
		expect(box("speed")).toHaveValue(3);
		expect(box("distance")).toHaveValue(1);
		expect(latest.sets[0]).toMatchObject({ incline: "10", done: true });
	});

	it("typing a new incline replaces the one already there", async () => {
		const set = { setNumber: 1, time: "3000", incline: "10", speed: "3.0" };
		render(<Harness initial={{ ...walk(), sets: [set] }} />);
		await userEvent.click(box("incline"));
		await userEvent.keyboard("12.5");
		expect(latest.sets[0].incline).toBe("12.5");
	});
});
