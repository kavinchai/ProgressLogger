import { useEffect, useState } from "react";
import useAuthStore from "../../store/authStore";
import useFinishStore from "../../store/finishStore";
import useAchievements from "../../hooks/useAchievements";
import useWorkouts from "../../hooks/useWorkouts";
import useWeightUnit from "../../hooks/useWeightUnit";
import Modal from "../Modal";
import { ListGroup } from "../ios/Ios";
import { Medal, MilestoneArt } from "./Achievement";
import {
	equivalentFor,
	newlyEarned,
	workoutVolume,
} from "../../utils/achievements";
import { localDateStr } from "../../utils/date";
import "./achievements.css";
import { readJSON, readString, writeJSON } from "../../utils/storage";

const SEEN_KEY = (user) => `achievements.seen:${user}`;
// Set to "off" to never show the sheet (the e2e tests use this).
const OFF_KEY = "achievements.celebrate";

// Without Finish Workout, a workout is over this long after its last set.
const WORKOUT_OVER_MS = 30 * 60 * 1000;

const readSeen = (user) => readJSON(SEEN_KEY(user), null);
const writeSeen = (user, ids) => writeJSON(SEEN_KEY(user), ids);
const celebrationsOff = () => readString(OFF_KEY) === "off";

/**
 * Shows today's total weight lifted (and what it's about the weight of) plus
 * any new badges, when Finish Workout is tapped, or the next time the app is
 * opened 30 minutes or more after the last set. New badges that didn't come
 * from sets just logged show straight away. The first time it runs for
 * someone, it only remembers what they already have.
 */
export default function AchievementCelebration() {
	const user = useAuthStore((s) => s.username);
	const achievements = useAchievements();
	const { data: workouts } = useWorkouts();
	const { unit, toDisplay } = useWeightUnit();
	const { lastSetAt, finishing, summaryShown } = useFinishStore();
	// The new badges' ids while the sheet is open, else null.
	const [fresh, setFresh] = useState(null);
	const [openedAt, setOpenedAt] = useState(() => Date.now());
	useEffect(() => {
		const onVisible = () =>
			document.visibilityState === "visible" && setOpenedAt(Date.now());
		document.addEventListener("visibilitychange", onVisible);
		return () => document.removeEventListener("visibilitychange", onVisible);
	}, []);
	const training = lastSetAt != null && openedAt - lastSetAt < WORKOUT_OVER_MS;
	const today = localDateStr(new Date());
	const todays = (workouts ?? []).filter((w) => w.sessionDate === today);
	// Never finished, but over by now.
	const over = lastSetAt != null && !training && todays.length > 0;

	const ids = achievements.earnedIds.join(",");
	useEffect(() => {
		if (achievements.loading || !user) return;
		const now = ids ? ids.split(",") : [];
		const seen = readSeen(user);
		if (seen == null) {
			writeSeen(user, now);
		}
		const added = newlyEarned(seen ?? now, now);
		if (!finishing && !over && (training || !added.length)) return;
		if (added.length) writeSeen(user, [...new Set([...seen, ...now])]);
		if (finishing || !celebrationsOff()) setFresh(added);
		summaryShown();
	}, [
		ids,
		achievements.loading,
		user,
		finishing,
		training,
		over,
		summaryShown,
	]);

	if (!fresh) return null;

	const todayVolume = todays.reduce((sum, w) => sum + workoutVolume(w), 0);
	const todaySets = todays.reduce((n, w) => n + w.exerciseSets.length, 0);
	const equal = equivalentFor(todayVolume);
	const badges = achievements.allBadges.filter((b) => fresh.includes(b.id));
	const milestones = achievements.volume.milestones.filter((m) =>
		fresh.includes(`volume-${m.id}`),
	);
	const weight = (lbs) =>
		`${Math.round(toDisplay(lbs)).toLocaleString()} ${unit}`;

	return (
		<Modal title="Nice Work" onClose={() => setFresh(null)} grouped>
			{todayVolume === 0 && todaySets > 0 && (
				<div className="celebration-card">
					<div className="celebration-kicker">Today you logged</div>
					<div className="celebration-total">
						{todaySets} {todaySets === 1 ? "set" : "sets"}
					</div>
				</div>
			)}
			{todayVolume > 0 && (
				<div className="celebration-card">
					<div className="celebration-kicker">Today you lifted a total of</div>
					<div className="celebration-total">{weight(todayVolume)}</div>
					{equal && (
						<>
							<div className="celebration-equal">
								About the weight of {equal.article}
							</div>
							<MilestoneArt milestone={equal} />
						</>
					)}
				</div>
			)}
			{fresh.length > 0 && (
				<ListGroup
					header={fresh.length === 1 ? "New achievement" : "New achievements"}
				>
					{milestones.map((m) => (
						<div key={m.id} className="ios-row milestone-row">
							<MilestoneArt milestone={m} width={56} />
							<span className="ios-row-text">
								<span className="ios-row-label">{m.name} lifted</span>
								<span className="ios-row-detail">{weight(m.lbs)} in total</span>
							</span>
						</div>
					))}
					{badges.map((b) => (
						<div key={b.id} className="ios-row">
							<Medal badge={b} size={40} />
							<span className="ios-row-text">
								<span className="ios-row-label">{b.name}</span>
								<span className="ios-row-detail">{b.detail}</span>
							</span>
						</div>
					))}
				</ListGroup>
			)}
		</Modal>
	);
}
