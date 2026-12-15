package com.example.flamingoandroid.presentation.viewmodels

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.flamingoandroid.data.models.Position
import com.example.flamingoandroid.data.repository.TableRepository
import com.example.flamingoandroid.util.FloorPlan
import com.example.flamingoandroid.util.PlanCell
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class FloorPlanUiState(
    val loading: Boolean = true,
    val areas: List<Position> = emptyList(),
    val area: Position? = null,
    val layout: Map<Int, PlanCell> = emptyMap(),
    val dirty: Boolean = false,
    val saving: Boolean = false,
    val message: String? = null,
)

class FloorPlanViewModel(private val repository: TableRepository = TableRepository()) : ViewModel() {

    private data class Edit(
        val areaId: String? = null,
        val draft: Map<Int, PlanCell>? = null,
        val saving: Boolean = false,
        val message: String? = null,
    )

    private val edit = MutableStateFlow(Edit())

    val uiState: StateFlow<FloorPlanUiState> = combine(repository.listenToPositions(), edit) { positions, e ->
        val areas = positions.filter { it.type.isNotBlank() }.sortedBy { it.type.trim().lowercase() }
        val area = areas.firstOrNull { it.id == e.areaId } ?: areas.firstOrNull()
        val count = area?.count ?: 0
        val saved = FloorPlan.resolve(count, FloorPlan.fromFirestore(area?.layout))
        // Re-resolved so a table added or removed meanwhile shows up in the draft.
        val layout = e.draft?.let { FloorPlan.resolve(count, it) } ?: saved
        FloorPlanUiState(
            loading = false,
            areas = areas,
            area = area,
            layout = layout,
            dirty = layout != saved,
            saving = e.saving,
            message = e.message,
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), FloorPlanUiState())

    fun selectArea(id: String) {
        edit.value = Edit(areaId = id)
    }

    fun change(layout: Map<Int, PlanCell>) = edit.update { it.copy(draft = layout) }

    fun reset() {
        uiState.value.area?.let { change(FloorPlan.resolve(it.count)) }
    }

    fun consumeMessage() = edit.update { it.copy(message = null) }

    fun save() {
        val state = uiState.value
        val area = state.area ?: return
        if (!state.dirty || state.saving) return
        edit.update { it.copy(areaId = area.id, saving = true) }
        viewModelScope.launch {
            val result = repository.saveLayout(area.id, state.layout)
            edit.update {
                if (result.isSuccess) {
                    it.copy(draft = null, saving = false, message = "Plan enregistré : ${area.type.trim()}")
                } else {
                    it.copy(saving = false, message = "Le plan n'a pas été enregistré. Vérifiez la connexion puis réessayez.")
                }
            }
        }
    }
}
