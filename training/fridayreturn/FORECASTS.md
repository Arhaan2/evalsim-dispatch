# Secondary check of the transition model

Before opening the fresh bank, specify two descriptive forecast scores. For the Friday PM demand hub use the multiclass Brier score (sum of squared differences between the three probabilities and the one-hot realized hub). For PM closure status use the binary Brier score (squared difference between the predicted closure probability and the observed zero or one). Lower scores mean more accurate probabilistic forecasts.

Average each score across all 32,768 fresh closure weeks. For every fit compare the original public prior, the model with full learned weight, and the blend actually selected. If selection retains fit 101 as a complete fallback, report the unused model forecasts separately and omit the selected scores. The Friday AM observation is the only model input. Use the Friday PM board only to score what actually happened. These scores are separate from the four registered operational tests.
