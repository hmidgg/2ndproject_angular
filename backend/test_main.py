from fastapi.testclient import TestClient

from backend.main import app, load_model_assets

client = TestClient(app)


def test_predict_matches_the_trained_random_forest() -> None:
    model, feature_names, baseline_values, target_names = load_model_assets()
    features = {
        "mean radius": baseline_values["mean radius"],
        "mean texture": baseline_values["mean texture"],
        "mean perimeter": baseline_values["mean perimeter"],
        "mean area": baseline_values["mean area"],
        "mean smoothness": baseline_values["mean smoothness"],
    }
    vector = [[baseline_values[name] for name in feature_names]]
    expected_prediction = target_names[int(model.predict(vector)[0])]
    expected_probabilities = {
        target_names[int(class_index)]: float(probability)
        for class_index, probability in zip(
            model.classes_,
            model.predict_proba(vector)[0],
            strict=True,
        )
    }

    response = client.post("/predict", json={"features": features})

    assert response.status_code == 200
    assert response.json() == {
        "prediction": expected_prediction,
        "probabilities": expected_probabilities,
    }


def test_predict_requires_all_five_supported_measurements() -> None:
    response = client.post(
        "/predict",
        json={
            "features": {
                "mean radius": 14.1,
                "mean texture": 19.2,
            }
        },
    )

    assert response.status_code == 422


def test_health_endpoint() -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
