package com.kavin.fitness.service;

import com.kavin.fitness.dto.MealRequest;
import com.kavin.fitness.dto.NutritionLogDTO;
import com.kavin.fitness.dto.NutritionLogRequest;
import com.kavin.fitness.dto.snapshot.MealSnapshot;
import com.kavin.fitness.dto.snapshot.NutritionLogSnapshot;
import com.kavin.fitness.model.Meal;
import com.kavin.fitness.model.NutritionLog;
import com.kavin.fitness.model.User;
import com.kavin.fitness.repository.MealRepository;
import com.kavin.fitness.repository.NutritionLogRepository;
import jakarta.persistence.EntityNotFoundException;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NutritionService {

    private final NutritionLogRepository nutritionLogRepository;
    private final MealRepository mealRepository;
    private final DeletionJournalService deletionJournal;

    @Transactional(readOnly = true)
    public List<NutritionLogDTO> getNutritionLog(Long userId) {
        return nutritionLogRepository.findByUserIdWithMealsOrderByLogDateAsc(userId).stream()
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    /** Create or update the day log (dayType + steps). */
    @Transactional
    public NutritionLogDTO upsertLog(User user, NutritionLogRequest request) {
        NutritionLog log =
                nutritionLogRepository
                        .findByUserIdAndLogDate(user.getId(), request.getLogDate())
                        .orElseGet(NutritionLog::new);
        log.setUser(user);
        log.setLogDate(request.getLogDate());
        log.setDayType(request.getDayType());
        return toDTO(nutritionLogRepository.save(log));
    }

    /** Add a meal to an existing day log. */
    @Transactional
    public NutritionLogDTO addMeal(Long logId, Long userId, MealRequest request) {
        NutritionLog log = resolveLog(logId, userId);
        String clientId = request.getClientId();
        // Sent before, but the phone never got the answer.
        if (clientId != null
                && log.getMeals().stream().anyMatch(m -> clientId.equals(m.getClientId()))) {
            return toDTO(log);
        }

        Meal meal = new Meal();
        meal.setNutritionLog(log);
        meal.setClientId(clientId);
        meal.setMealLabel(request.getMealLabel());
        meal.setMealName(request.getMealName());
        meal.setRestaurant(request.getRestaurant());
        meal.setCalories(request.getCalories());
        meal.setProteinGrams(request.getProteinGrams());
        log.getMeals().add(meal);
        return toDTO(nutritionLogRepository.save(log));
    }

    /** Update an existing meal. */
    @Transactional
    public NutritionLogDTO updateMeal(Long logId, Long mealId, Long userId, MealRequest request) {
        NutritionLog log = resolveLog(logId, userId);
        Meal meal =
                mealRepository
                        .findById(mealId)
                        .filter(
                                existingMeal ->
                                        existingMeal.getNutritionLog().getId().equals(logId))
                        .orElseThrow(() -> new EntityNotFoundException("Meal not found"));
        meal.setMealLabel(request.getMealLabel());
        meal.setMealName(request.getMealName());
        meal.setRestaurant(request.getRestaurant());
        meal.setCalories(request.getCalories());
        meal.setProteinGrams(request.getProteinGrams());
        mealRepository.save(meal);
        // reload with fresh meals
        return toDTO(
                nutritionLogRepository.findByUserIdWithMealsOrderByLogDateAsc(userId).stream()
                        .filter(nutritionLog -> nutritionLog.getId().equals(logId))
                        .findFirst()
                        .orElse(log));
    }

    /** Delete an entire day log (and its meals via cascade). */
    @Transactional
    public void deleteLog(Long logId, Long userId) {
        NutritionLog log = resolveLog(logId, userId);
        List<MealRequest> mealSnapshots =
                log.getMeals().stream().map(this::toMealRequest).collect(Collectors.toList());
        deletionJournal.record(
                log.getUser(),
                DeletionJournalService.TYPE_NUTRITION_LOG,
                String.format(
                        "Nutrition log %s (%s, %d meal%s)",
                        log.getLogDate(),
                        log.getDayType(),
                        mealSnapshots.size(),
                        mealSnapshots.size() == 1 ? "" : "s"),
                new NutritionLogSnapshot(log.getLogDate(), log.getDayType(), mealSnapshots));
        nutritionLogRepository.delete(log);
    }

    /** Delete a meal. */
    @Transactional
    public void deleteMeal(Long logId, Long mealId, Long userId) {
        NutritionLog log = resolveLog(logId, userId);
        Meal meal =
                mealRepository
                        .findById(mealId)
                        .filter(
                                existingMeal ->
                                        existingMeal.getNutritionLog().getId().equals(logId))
                        .orElseThrow(() -> new EntityNotFoundException("Meal not found"));
        deletionJournal.record(
                log.getUser(),
                DeletionJournalService.TYPE_MEAL,
                String.format(
                        "Meal %s (%d kcal, %dg protein) on %s",
                        meal.getMealName() != null && !meal.getMealName().isBlank()
                                ? "\"" + meal.getMealName() + "\""
                                : "(unnamed)",
                        meal.getCalories(),
                        meal.getProteinGrams(),
                        log.getLogDate()),
                new MealSnapshot(
                        log.getId(),
                        meal.getMealLabel(),
                        meal.getMealName(),
                        meal.getRestaurant(),
                        meal.getCalories(),
                        meal.getProteinGrams()));
        mealRepository.delete(meal);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private static final List<String> SLOT_LABELS = List.of("breakfast", "lunch", "dinner");

    /** Breakfast, Lunch, Dinner first; every other meal after them in the order it was added. */
    private static final Comparator<Meal> MEAL_ORDER =
            Comparator.comparingInt(NutritionService::slotRank)
                    .thenComparing(Meal::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    private static int slotRank(Meal meal) {
        String label = meal.getMealLabel();
        int idx = label == null ? -1 : SLOT_LABELS.indexOf(label.trim().toLowerCase());
        return idx == -1 ? SLOT_LABELS.size() : idx;
    }

    private NutritionLog resolveLog(Long logId, Long userId) {
        return nutritionLogRepository
                .findById(logId)
                .filter(nutritionLog -> nutritionLog.getUser().getId().equals(userId))
                .orElseThrow(() -> new EntityNotFoundException("Nutrition log not found"));
    }

    private MealRequest toMealRequest(Meal meal) {
        MealRequest req = new MealRequest();
        req.setMealLabel(meal.getMealLabel());
        req.setMealName(meal.getMealName());
        req.setRestaurant(meal.getRestaurant());
        req.setCalories(meal.getCalories());
        req.setProteinGrams(meal.getProteinGrams());
        return req;
    }

    private NutritionLogDTO toDTO(NutritionLog log) {
        List<NutritionLogDTO.MealDTO> mealDTOs =
                log.getMeals().stream()
                        .sorted(MEAL_ORDER)
                        .map(
                                meal ->
                                        new NutritionLogDTO.MealDTO(
                                                meal.getId(),
                                                meal.getMealLabel(),
                                                meal.getMealName(),
                                                meal.getRestaurant(),
                                                meal.getCalories(),
                                                meal.getProteinGrams()))
                        .collect(Collectors.toList());

        int totalCalories = log.getMeals().stream().mapToInt(Meal::getCalories).sum();
        int totalProtein = log.getMeals().stream().mapToInt(Meal::getProteinGrams).sum();

        return new NutritionLogDTO(
                log.getId(),
                log.getLogDate(),
                log.getDayType(),
                totalCalories,
                totalProtein,
                mealDTOs);
    }
}
