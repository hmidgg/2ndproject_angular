from functools import lru_cache
from typing import Literal

import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import RandomForestClassifier

Diagnosis = Literal["benign", "malignant"]


class ClinicalFeatures(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    mean_radius: float = Field(alias="mean radius", gt=0, allow_inf_nan=False)
    mean_texture: float = Field(alias="mean texture", gt=0, allow_inf_nan=False)
    mean_perimeter: float = Field(alias="mean perimeter", gt=0, allow_inf_nan=False)
    mean_area: float = Field(alias="mean area", gt=0, allow_inf_nan=False)
    mean_smoothness: float = Field(alias="mean smoothness", gt=0, allow_inf_nan=False)


class PredictionRequest(BaseModel):
    features: ClinicalFeatures


class PredictionResponse(BaseModel):
    prediction: Diagnosis
    probabilities: dict[Diagnosis, float]


@lru_cache(maxsize=1)
def load_model_assets() -> tuple[
    RandomForestClassifier,
    tuple[str, ...],
    dict[str, float],
    tuple[str, ...],
]:
    dataset = load_breast_cancer()
    feature_names = tuple(str(name) for name in dataset.feature_names)
    baseline_values = {
        name: float(value)
        for name, value in zip(feature_names, dataset.data.mean(axis=0), strict=True)
    }

    model = RandomForestClassifier(random_state=42)
    model.fit(dataset.data, dataset.target)

    return model, feature_names, baseline_values, tuple(dataset.target_names)


app = FastAPI(
    title="OncePredict API",
    description="Educational breast cancer classification demo. Not for clinical use.",
    version="1.0.0",
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/predict", response_model=PredictionResponse)
def predict(request: PredictionRequest) -> PredictionResponse:
    model, feature_names, baseline_values, target_names = load_model_assets()
    input_values = baseline_values.copy()
    input_values.update(request.features.model_dump(by_alias=True))

    feature_vector = np.array(
        [[input_values[name] for name in feature_names]],
        dtype=np.float64,
    )
    predicted_class = int(model.predict(feature_vector)[0])
    class_probabilities = model.predict_proba(feature_vector)[0]
    probabilities = {
        target_names[int(class_index)]: float(probability)
        for class_index, probability in zip(
            model.classes_,
            class_probabilities,
            strict=True,
        )
    }

    return PredictionResponse(
        prediction=target_names[predicted_class],  # type: ignore[arg-type]
        probabilities=probabilities,  # type: ignore[arg-type]
    )
