package db.migration;

import com.kavin.fitness.service.ActivityNames;
import java.math.BigDecimal;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/**
 * Older runs were sometimes logged as a lift with the numbers in the name ("Run 3 miles 27:44").
 * Each becomes Run with its distance and time in their own columns, like a run logged today; a
 * hold ("Plank 60s") keeps its weight as added weight, and an older "Running" run becomes "Run".
 * Lifts are left alone.
 */
public class V27__Split_activity_names extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws Exception {
        try (Statement select = context.getConnection().createStatement();
                ResultSet rows =
                        select.executeQuery(
                                "SELECT id, exercise_name, distance_meters, duration_seconds,"
                                        + " weight_lbs, bodyweight, added_weight_lbs"
                                        + " FROM exercise_set");
                PreparedStatement update =
                        context.getConnection()
                                .prepareStatement(
                                        "UPDATE exercise_set SET exercise_name = ?,"
                                                + " distance_meters = ?, duration_seconds = ?,"
                                                + " reps = 0, weight_lbs = ?, bodyweight = FALSE,"
                                                + " added_weight_lbs = ? WHERE id = ?");
                PreparedStatement rename =
                        context.getConnection()
                                .prepareStatement(
                                        "UPDATE exercise_set SET exercise_name = ? WHERE id = ?")) {
            while (rows.next()) {
                String name = rows.getString("exercise_name");
                BigDecimal meters = rows.getBigDecimal("distance_meters");
                Integer seconds = (Integer) rows.getObject("duration_seconds");
                ActivityNames.Split split = ActivityNames.split(name);
                if (split == null) {
                    // An older run saved as "Running" joins the runs saved as "Run".
                    String saved = ActivityNames.savedName(name);
                    if ((meters != null || seconds != null) && !saved.equals(name)) {
                        rename.setString(1, saved);
                        rename.setLong(2, rows.getLong("id"));
                        rename.addBatch();
                    }
                    continue;
                }
                update.setString(1, split.name());
                update.setBigDecimal(2, meters != null ? meters : split.distanceMeters());
                update.setObject(
                        3,
                        seconds != null ? seconds : split.durationSeconds(),
                        java.sql.Types.INTEGER);
                // A hold keeps the weight it was done with, as added weight; a run has none.
                BigDecimal added = null;
                if (split.distanceMeters() == null && meters == null) {
                    added =
                            rows.getBoolean("bodyweight")
                                    ? rows.getBigDecimal("added_weight_lbs")
                                    : rows.getBigDecimal("weight_lbs");
                    if (added != null && added.signum() <= 0) added = null;
                }
                update.setBigDecimal(4, added != null ? added : BigDecimal.ZERO);
                update.setBigDecimal(5, added);
                update.setLong(6, rows.getLong("id"));
                update.addBatch();
            }
            update.executeBatch();
            rename.executeBatch();
        }
    }
}
