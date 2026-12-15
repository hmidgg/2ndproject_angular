# OncePredict — Patient Records Demo

An Angular and Tailwind CSS patient-record prototype connected to a FastAPI breast-cancer classification demo. It is not a medical product and must not be used to diagnose or guide treatment.

## Run the app locally

### 1. Get the project

Clone the repository from GitHub, then open the project folder in VS Code:

```bash
git clone https://github.com/hmidgg/2ndproject_angular.git
cd 2ndproject_angular
code .
```

Install [Node.js and npm](https://nodejs.org/) and [Python](https://www.python.org/downloads/) first.

### 2. Start the FastAPI backend

In a terminal, install the Python dependencies and start the API:

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Keep this terminal running. The API is available at [http://localhost:8000](http://localhost:8000).

### 3. Start the Angular app

Open a second terminal at the project root (the folder containing `package.json`), then run:

```bash
npm install
npm start
```

Open [http://localhost:4200](http://localhost:4200). During local development, Angular proxies `/predict` requests to the backend on port `8000`, so keep both terminals running to perform an analysis.

Patient profiles and their analysis history are stored in the browser's localStorage on this device only. They are not shared across browsers or devices and can be removed by clearing browser storage. Do not enter real patient information in this demo.

The patient file stores name, age, and analysis history in the browser. Patient name and age can be edited. A saved analysis can be reopened with its previous measurements; submitting corrected values reruns the model and updates that same analysis entry. The model request contains only the five clinical measurements listed below; patient details are not sent to FastAPI.

## FastAPI contract

The interface sends the five editable measurements to `POST /predict`:

```json
{
  "features": {
    "mean radius": 14.1273,
    "mean texture": 19.2896,
    "mean perimeter": 91.969,
    "mean area": 654.889,
    "mean smoothness": 0.09636
  }
}
```

The API responds with the predicted class and both class probabilities:

```json
{
  "prediction": "benign",
  "probabilities": {
    "benign": 0.97,
    "malignant": 0.03
  }
}
```

Probabilities are expected as numbers between `0` and `1` and should sum to approximately `1`. The backend fills the other model features using the same baseline values as its trained model. Each result and its input measurements are saved under the selected patient in browser storage. API errors are displayed in the interface rather than replaced with a simulated result.

For production, configure your web server to route `/predict` to FastAPI and apply the appropriate network and privacy controls. The development proxy is defined in `proxy.conf.json`. If your FastAPI route uses a different path, update the URL in `DiagnosisApiService` and the matching entry in `proxy.conf.json`.

## Build and tests

```bash
npm run build
npm test
```
