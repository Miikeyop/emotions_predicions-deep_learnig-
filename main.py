from contextlib import asynccontextmanager
from fastapi import FastAPI,HTTPException
from pydantic import BaseModel,Field
from keras.models import load_model
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from tensorflow.keras.preprocessing.text import Tokenizer
from tensorflow.keras.preprocessing.sequence import pad_sequences
from fastapi.responses import FileResponse
import numpy as np
import pickle  


import re 


# constraints

model_path="Artifacts/bidirGRU.keras"
tokenizer_path="Artifacts/tokenizer.pkl"
max_sequence_length=50
emotion_labels=['sadness','joy','love','angry','happy']

EMOTION_EMOJIS = {
    "sadness": "😢",
    "joy": "😊",
    "love": "❤️",
    "anger": "😠",
    "fear": "😨",
    "surprise": "😲",
}

# cleans raw text to same as trining format

def preprocess_text(text:str)->str:

    text=text.lower()
    text=re.sub(r"'","",text)
    text=re.sub(r"[^a-z0-9\s]"," ",text).strip()
    return text

#check input and output field with the help of python

class TextInput(BaseModel):
    text:str=Field(
        ...,
        min_length=1,
        max_length=2000,
        description="the sentence to analyze",
        json_schema_extra={"example":"i feel very happy"}
    )

class PredictionResponse(BaseModel):
    text:str
    predicted_emotion:str
    confidence:float
    all_prediction:dict[str,float]

class HealthResponse(BaseModel):
    status:str
    model_loaded:bool


# life span to process all the request without loading model 
# again and again until server is start
dl_model={}

@asynccontextmanager
async def lifespan(app:FastAPI):
    print("loading the model and the tokenizer")

    dl_model["BiGRU"]=load_model(model_path)
    with open(tokenizer_path,'rb') as file:
        dl_model["Tokenizer"]=tokenizer=pickle.load(file)

    print("model are loaded successfully")

    yield # pause model is loaded server is runing 
    #and at this point model will wait for request

    dl_model.clear() # clear model when server is stop

# mount the static files to the fastapi 
app=FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_headers=["*"],
    allow_methods=["*"],
)

app.mount("/static",StaticFiles(directory="static"),name="static")

#server ui at homepage      
@app.get("/",include_in_schema=False)
def server_ui():
    return FileResponse('static/index.html')


# health route

@app.get('/health',response_model=HealthResponse )
def health_check():
    return HealthResponse(status="server is running",model_loaded=bool(dl_model))

@app.post('/predict',response_model=PredictionResponse)
def predict_emotion(input_text:TextInput):
    # clean the input 
    BiGRU_model=dl_model.get("BiGRU")
    tokenizer_model=dl_model.get("Tokenizer")

    if BiGRU_model is None or tokenizer_model is None:
        raise HTTPException(status_code=503 ,detail="Model is not loaded yet ,Please try again")
    cleaned_text=preprocess_text(input_text.text)

    # words into numbers (tokenizer)
    
    tokenized_text=tokenizer_model.texts_to_sequences([cleaned_text])
    padded_seq=pad_sequences(
        tokenized_text,
        maxlen=max_sequence_length,
        padding="post",
        truncating="post"
        )
    #retunn list but we only want probalities 
    probabilities=BiGRU_model.predict(padded_seq)[0]
    top_probabilities_index=int(np.argmax(probabilities))
    all_probabilities = {
    label: float(prob)
    for label, prob in zip(emotion_labels, probabilities)
}

    return PredictionResponse(
        text=input_text.text,
        predicted_emotion=emotion_labels[top_probabilities_index],
        confidence=float(probabilities[top_probabilities_index]),
        all_prediction=all_probabilities
    )


                
